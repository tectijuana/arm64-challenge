"""Validate typed exercise contracts and generate trusted AArch64 entry points."""
import json
import math
import re
import struct
from decimal import Decimal, localcontext

SCALARS = {"i64", "scaled", "f64"}
POINTERS = {"i64_array", "utf8"}
DECIMAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
ENTRY = "__tecnm_arm64_entry"

PROLOGUE = f"""
.text
.global {ENTRY}
{ENTRY}:
    mov x0, #38
    mov x1, #1
    mov x2, #0
    mov x3, #0
    mov x4, #0
    mov x8, #167
    svc #0
    cbnz x0, .Lfailed
    mov x0, #1
    mov x1, #0
    adr x2, .Lprogram
    mov x8, #277
    svc #0
    cbnz x0, .Lfailed
"""

# Only exit/exit_group, write(1, …) and, for standalone mode, read(0, …).
def seccomp(stdin):
    instructions = [(0x20,0,0,4),(0x15,0,0,0xc00000b7),(0x20,0,0,0)]
    jumps = [(1, "false", "deny")]
    for syscall in (93,94):
        jumps.append((len(instructions), "true", "allow"))
        instructions.append((0x15,0,0,syscall))
    if stdin:
        jumps.append((len(instructions), "true", "read"))
        instructions.append((0x15,0,0,63))
    jumps.append((len(instructions), "false", "deny"))
    instructions.extend([(0x15,0,0,64),(0x20,0,0,16),(0x15,0,0,1)])
    jumps.extend([(len(instructions)-1,"true","allow"),(len(instructions)-1,"false","deny")])
    if stdin:
        read = len(instructions)
        instructions.extend([(0x20,0,0,16),(0x15,0,0,0)])
        jumps.extend([(len(instructions)-1,"true","allow"),(len(instructions)-1,"false","deny")])
    targets = {"deny":len(instructions),"allow":len(instructions)+1}
    if stdin:
        targets["read"] = read
    instructions.extend([(0x06,0,0,0),(0x06,0,0,0x7fff0000)])
    for i, branch, target in jumps:
        op,jt,jf,k = instructions[i]
        offset = targets[target]-i-1
        instructions[i] = (op,offset if branch=="true" else jt,offset if branch=="false" else jf,k)
    table = "\n".join(f".hword {op}; .byte {jt},{jf}; .word {k}" for op,jt,jf,k in instructions)
    return f"""
.Lfailed:
    mov x0, #125
    mov x8, #93
    svc #0
.section .rodata
.balign 8
.Lprogram: .hword {len(instructions)}
    .zero 6
    .quad .Lfilter
.Lfilter:
{table}
.section .note.GNU-stack,"",%progbits
"""


def bounded(value, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError("value outside contract limits")
    return value


def integer(value):
    if isinstance(value, bool) or not isinstance(value,(str,int)) or not re.fullmatch(r"-?[0-9]{1,19}",str(value)):
        raise ValueError("invalid int64")
    number = int(value)
    if not -(1 << 63) <= number < (1 << 63):
        raise ValueError("invalid int64")
    return number


def decimal(value):
    if not isinstance(value,str) or len(value)>64 or not DECIMAL.fullmatch(value):
        raise ValueError("invalid decimal")
    result = Decimal(value)
    if not -324 <= result.adjusted() <= 308:
        raise ValueError("invalid decimal exponent")
    return result


def floating(value):
    number = float(decimal(value))
    if not math.isfinite(number):
        raise ValueError("invalid f64")
    return number


def address(reg, label):
    return [f"adrp {reg}, {label}", f"add {reg}, {reg}, :lo12:{label}"]


def xreg(reg):
    return isinstance(reg,str) and bool(re.fullmatch(r"x[0-7]",reg))


def dreg(reg):
    return isinstance(reg,str) and bool(re.fullmatch(r"d[0-7]",reg))


class Field:
    def __init__(self, spec, output=False):
        if not isinstance(spec,dict) or spec.get("type") not in SCALARS|POINTERS:
            raise ValueError("invalid field")
        self.kind = spec["type"]
        self.limit = bounded(spec.get("max"),1,1024) if self.kind in POINTERS else 0
        self.scale = bounded(spec.get("scale"),0,9) if self.kind=="scaled" else 0
        self.text = spec.get("text","integer")
        if self.kind=="scaled" and self.text not in ("integer","decimal"):
            raise ValueError("invalid scaled representation")
        self.absolute = floating(spec["absTol"]) if self.kind=="f64" and output else 0
        self.relative = floating(spec["relTol"]) if self.kind=="f64" and output else 0
        if not 0 <= self.absolute <= 1 or not 0 <= self.relative <= 1:
            raise ValueError("invalid f64 tolerance")

    @property
    def size(self):
        if self.kind=="i64_array":
            return 8 + 8*self.limit
        if self.kind=="utf8":
            return 8 + ((self.limit+7)//8)*8
        return 8

    def value(self,value):
        if self.kind=="i64_array":
            if not isinstance(value,list) or len(value)>self.limit:
                raise ValueError("invalid array")
            return [integer(x) for x in value]
        if self.kind=="utf8":
            if not isinstance(value,str) or any(x in value for x in ("\0","\n","\r")) or len(value.encode())>self.limit:
                raise ValueError("invalid UTF-8 line")
            return value
        return floating(value) if self.kind=="f64" else integer(value)

    def line(self,raw):
        value=self.value(raw)
        if self.kind=="i64_array":
            return json.dumps(value,separators=(",",":"))
        if self.kind=="scaled" and self.text=="decimal":
            return format(Decimal(value).scaleb(-self.scale), f".{self.scale}f")
        if self.kind=="f64":
            return raw
        return str(value)

    def parse(self,line):
        if self.kind=="i64_array":
            return self.value(json.loads(line))
        if self.kind=="scaled" and self.text=="decimal":
            with localcontext() as context:
                context.prec=80
                raw=decimal(line).scaleb(self.scale)
                if raw!=raw.to_integral_value() or not -(1<<63)<=raw<(1<<63):
                    raise ValueError("decimal is not exactly representable")
                return int(raw)
        return self.value(line)

    def bytes(self,value):
        if self.kind=="i64_array":
            return struct.pack("<"+"q"*len(value),*value)
        if self.kind=="utf8":
            return value.encode()
        return struct.pack("<d" if self.kind=="f64" else "<q",value)

    def decode(self,raw):
        if self.kind in POINTERS:
            length=struct.unpack_from("<Q",raw)[0]
            if length>self.limit:
                raise ValueError("invalid output length")
            if self.kind=="utf8":
                return self.value(raw[8:8+length].decode())
            return list(struct.unpack_from("<"+"q"*length,raw,8))
        return struct.unpack("<d" if self.kind=="f64" else "<q",raw)[0]

    def matches(self,got,want):
        if self.kind=="f64":
            return math.isfinite(got) and math.isclose(got,want,abs_tol=self.absolute,rel_tol=self.relative)
        return got==want


class Contract:
    def __init__(self,spec):
        if not isinstance(spec,dict) or spec.get("schema")!=1:
            raise ValueError("invalid schema")
        self.modes=spec["modes"]
        if not isinstance(self.modes,list) or not 1<=len(self.modes)<=2 or len(set(self.modes))!=len(self.modes) or set(self.modes)-{"function","program"}:
            raise ValueError("invalid modes")
        if not isinstance(spec["inputs"],list) or not isinstance(spec["outputs"],list) or len(spec["inputs"])>8 or not 1<=len(spec["outputs"])<=8:
            raise ValueError("invalid fields")
        self.inputs=[Field(x) for x in spec["inputs"]]
        self.outputs=[Field(x,output=True) for x in spec["outputs"]]
        self.size=sum(x.size for x in self.outputs)
        limits=spec["limits"]
        self.functional=bounded(limits["functional"],1,12)
        self.edge=bounded(limits["edge"],1,12)
        self.timeout=bounded(limits["timeoutMs"],100,2000)
        self.stdout=bounded(limits["stdout"],8,4096)
        self.symbol=None
        if "function" not in self.modes:
            return
        self.symbol=spec["symbol"]
        if not isinstance(self.symbol,str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,63}",self.symbol) or self.symbol in (ENTRY,"_start"):
            raise ValueError("invalid symbol")
        self.args=spec["args"]
        self.result=spec["result"]
        if not isinstance(self.args,list) or len(self.args)!=len(self.inputs) or self.size>self.stdout:
            raise ValueError("invalid arguments or output size")
        used=[]
        for field,arg in zip(self.inputs,self.args):
            regs=arg.split("/") if isinstance(arg,str) else []
            if field.kind in POINTERS:
                valid=len(regs)==2 and all(xreg(r) for r in regs)
            else:
                valid=len(regs)==1 and (dreg(regs[0]) if field.kind=="f64" else xreg(regs[0]))
            if not valid:
                raise ValueError("invalid register")
            used.extend(regs)
        if isinstance(self.result,str):
            if not self.result.startswith("buffer:") or not xreg(self.result[7:]):
                raise ValueError("invalid output buffer")
            used.append(self.result[7:])
        elif (not isinstance(self.result,list) or len(self.result)!=len(self.outputs) or len(set(self.result))!=len(self.result) or
            any(field.kind not in SCALARS or not (dreg(reg) if field.kind=="f64" else xreg(reg)) for reg,field in zip(self.result,self.outputs))):
            raise ValueError("invalid return registers")
        if len(used)!=len(set(used)):
            raise ValueError("duplicate argument register")

    def prepare(self,tests):
        groups=(tests["functional"],tests["edge"])
        if any(not isinstance(group,list) or not 1<=len(group)<=limit for group,limit in zip(groups,(self.functional,self.edge))):
            raise ValueError("invalid case groups")
        cases=[]
        seen=set()
        for case in groups[0]+groups[1]:
            if not isinstance(case["inputs"],list) or not isinstance(case["expected"],list) or len(case["inputs"])!=len(self.inputs) or len(case["expected"])!=len(self.outputs):
                raise ValueError("invalid case")
            raw=case["inputs"]
            values=[field.value(value) for field,value in zip(self.inputs,raw)]
            key=json.dumps(values,ensure_ascii=False)
            if key in seen:
                raise ValueError("duplicated inputs")
            seen.add(key)
            expected=[field.value(value) for field,value in zip(self.outputs,case["expected"])]
            record={}
            if "program" in self.modes:
                record["stdin"]="".join(field.line(value)+"\n" for field,value in zip(self.inputs,raw))
            if "function" in self.modes:
                record["harness"]=self.function(values)
            cases.append((record,expected))
        return cases

    def function(self,values):
        code=[]
        data=[]
        for index,(field,value,arg) in enumerate(zip(self.inputs,values,self.args)):
            label=f".Larg{index}"
            raw=field.bytes(value)
            data.append(".balign 8\n"+label+":\n"+asm_bytes(raw or b"\0"))
            if field.kind in POINTERS:
                pointer,count=arg.split("/")
                code.extend(address(pointer,label) if raw else [f"mov {pointer}, #0"])
                code.append(f"mov {count}, #{len(value) if field.kind=='i64_array' else len(raw)}")
            else:
                code.extend(address("x9",label)+[f"ldr {arg}, [x9]"])
        if isinstance(self.result,str):
            code.extend(address("x9",".Lbefore")+["mov x10, #0x523b","str x10, [x9]"])
            code.extend(address("x9",".Lafter")+["str x10, [x9]"])
            code.extend(address(self.result[7:],".Lout"))
        code.append(f"bl {self.symbol}")
        if isinstance(self.result,str):
            code.extend(["mov x10, #0x523b",*address("x9",".Lbefore"),"ldr x11,[x9]","cmp x10,x11","b.ne .Lfailed",
                         *address("x9",".Lafter"),"ldr x11,[x9]","cmp x10,x11","b.ne .Lfailed"])
            code.extend(address("x9",".Lout"))
        else:
            code.extend(address("x9",".Lout"))
            code.extend(f"str {reg}, [x9, #{i*8}]" for i,reg in enumerate(self.result))
        code.extend(["mov x1, x9","mov x0, #1",f"mov x2, #{self.size}","mov x8, #64","svc #0","mov x0, #0","mov x8, #93","svc #0"])
        return PROLOGUE+"\n".join(code)+"\n"+seccomp(False)+"\n.section .rodata\n"+"\n".join(data)+f"""
.bss
.balign 8
.Lbefore: .zero 8
.Lout: .zero {self.size}
.Lafter: .zero 8
"""

    def compare(self,mode,raw,want):
        try:
            if mode=="program":
                text=raw.decode("utf-8").removesuffix("\n")
                lines=text.split("\n")
                if len(lines)!=len(self.outputs):
                    return False
                got=[field.parse(line) for field,line in zip(self.outputs,lines)]
            else:
                if len(raw)!=self.size:
                    return False
                got=[]
                offset=0
                for field in self.outputs:
                    got.append(field.decode(raw[offset:offset+field.size]))
                    offset+=field.size
            return all(field.matches(a,b) for field,a,b in zip(self.outputs,got,want))
        except (ValueError, OverflowError, struct.error):
            return False


def asm_bytes(raw):
    return "\n".join(".byte "+",".join(map(str,raw[i:i+32])) for i in range(0,len(raw),32))


def program_gate():
    # Do not consume argc, argv or the process stack while installing seccomp.
    return PROLOGUE+"mov x0,#0\nmov x1,#0\nmov x2,#0\nmov x3,#0\nmov x4,#0\nmov x8,#0\nb _start\n"+seccomp(True)
