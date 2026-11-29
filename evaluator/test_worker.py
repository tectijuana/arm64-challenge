import datetime as dt
import unittest
import struct
from copy import deepcopy

from harness import Contract, seccomp
from sandbox import ENTRY, assembly_command, build_toolchain, link_command, mode_for
from worker import FIXTURES, deliver, evaluate, fixture_job


class ProtocolTest(unittest.TestCase):
    def test_corrupt_source_never_reaches_sandbox(self):
        class RejectExecution:
            def run(self, payload):
                raise AssertionError("corrupted bytes reached sandbox")

        job = fixture_job(FIXTURES / "01-correcto.s")
        job["sha"] = "0" * 64
        self.assertEqual(evaluate(RejectExecution(), job), {"infrastructure": True, "code": "source_integrity"})

    def test_temporary_http_failure_retries_same_report(self):
        class PortalFixture:
            def __init__(self):
                self.calls = []

            def call(self, action, payload):
                self.calls.append((action, deepcopy(payload)))
                return (503, None) if len(self.calls) == 1 else (200, {"ok": True})

        portal = PortalFixture()
        job = fixture_job(FIXTURES / "01-correcto.s")
        job["expires"] = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=2)).isoformat()
        self.assertTrue(deliver(portal, job, {"infrastructure": True, "code": "sandbox_unavailable"}, sleep=lambda _: None))
        self.assertEqual(len(portal.calls), 2)
        self.assertEqual(portal.calls[0], portal.calls[1])


class ContractTest(unittest.TestCase):
    def test_fixed_build_profiles(self):
        self.assertEqual(assembly_command("student.s","student.o",build_toolchain("binutils"))[0],"as")
        self.assertEqual(assembly_command("student.s","student.o",build_toolchain("gcc"))[:4],
                         ["gcc","-c","-x","assembler"])
        command=link_command("student","harness.o","student.o","gcc")
        self.assertEqual(command[:4],["gcc","-nostdlib","-static","-no-pie"])
        self.assertIn("-Wl,--build-id=none,-e,"+ENTRY+",-z,noexecstack",command)
        self.assertFalse(any(arg.startswith("-l") for arg in command))
        with self.assertRaises(ValueError):
            build_toolchain("custom-driver")

    def spec(self,inputs,outputs,**extra):
        return {"schema":1,"modes":["program"],"inputs":inputs,"outputs":outputs,
                "limits":{"functional":8,"edge":8,"timeoutMs":1000,"stdout":256},**extra}

    def test_text_arrays_and_multiple_results(self):
        contract=Contract(self.spec([{"type":"utf8","max":32},{"type":"i64_array","max":4}],
                                    [{"type":"utf8","max":32},{"type":"i64_array","max":4}]))
        cases=contract.prepare({"functional":[{"inputs":["México",["-2","3"]],"expected":["México",["3","-2"]]}],
                                "edge":[{"inputs":["",[]],"expected":["",[]]}]})
        self.assertEqual(cases[0][0]["stdin"],"México\n[-2,3]\n")
        self.assertTrue(contract.compare("program","México\n[3,-2]\n".encode(),cases[0][1]))
        self.assertFalse(contract.compare("program","México\n[3,-2,0]".encode(),cases[0][1]))

    def test_scale_and_f64_contract(self):
        outputs=[{"type":"scaled","scale":2,"text":"decimal"},{"type":"f64","absTol":"1e-6","relTol":"1e-9"}]
        contract=Contract(self.spec([],outputs))
        self.assertTrue(contract.compare("program",b"2.54\n0.30000000004\n",[254,0.3]))
        self.assertFalse(contract.compare("program",b"254\n0.3\n",[254,0.3]))
        self.assertFalse(contract.compare("program",b"2.54\nnan\n",[254,0.3]))
        self.assertFalse(contract.compare("program",b"2.541\n0.3\n",[254,0.3]))

    def test_function_buffer_and_fp_register(self):
        spec=self.spec([{"type":"f64"}],[{"type":"f64","absTol":"1e-6","relTol":"0"}])
        spec.update(modes=["function"],symbol="media",args=["d0"],result=["d0"])
        contract=Contract(spec)
        self.assertIn("ldr d0",contract.function([0.25]))
        self.assertTrue(contract.compare("function",struct.pack("<d",0.25000001),[0.25]))
        spec.update(inputs=[{"type":"utf8","max":8}],outputs=[{"type":"utf8","max":8}],args=["x0/x1"],result="buffer:x2")
        contract=Contract(spec)
        self.assertIn(".Lafter",contract.function(["á"]))
        self.assertTrue(contract.compare("function",struct.pack("<Q",2)+"á".encode()+b"\0"*6,["á"]))
        self.assertFalse(contract.compare("function",struct.pack("<Q",9)+b"\0"*8,[""]))

    def test_rejects_unsafe_or_duplicate_contracts(self):
        spec=self.spec([{"type":"i64"}],[{"type":"i64"}])
        contract=Contract(spec)
        sample={"inputs":["1"],"expected":["1"]}
        with self.assertRaises(ValueError):
            contract.prepare({"functional":[sample],"edge":[sample]})
        spec["limits"]["functional"]=100
        with self.assertRaises(ValueError):
            Contract(spec)

    def test_mode_precedence_and_filter_rules(self):
        self.assertEqual(mode_for({"_start":"T","prueba":"T"},["function","program"],"prueba"),"program")
        self.assertEqual(mode_for({"_start":"T","prueba":"T"},["function"],"prueba"),"function")
        for standalone in (False,True):
            instructions=[]
            for line in seccomp(standalone).splitlines():
                if line.startswith(".hword "):
                    fields=line.replace(".hword ","").replace("; .byte ",",").replace("; .word ",",")
                    instructions.append(tuple(map(int,fields.split(","))))
            def allowed(call,fd,arch=0xc00000b7):
                data={0:call,4:arch,16:fd}
                pc=0
                while True:
                    op,jt,jf,value=instructions[pc]
                    if op==6:return value==0x7fff0000
                    if op==32:loaded=data[value]
                    elif op==21:pc+=jt if loaded==value else jf
                    pc+=1
            self.assertTrue(allowed(93,0))
            self.assertTrue(allowed(64,1))
            self.assertFalse(allowed(64,2))
            self.assertEqual(allowed(63,0),standalone)
            self.assertFalse(allowed(63,1))
            for syscall in (198, 220, 221, 281, 435):
                self.assertFalse(allowed(syscall,0))
            self.assertFalse(allowed(64,1,0))


if __name__ == "__main__":
    unittest.main()
