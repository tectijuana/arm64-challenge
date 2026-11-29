// Modalidad autónoma. La paridad decimal depende del último dígito.
.bss
buffer: .skip 64
.text
.global _start
_start:
    mov x0, #0
    adrp x1, buffer
    add x1, x1, :lo12:buffer
    mov x2, #64
    mov x8, #63
    svc #0
    cmp x0, #0
    b.le 2f
    mov x3, #0
1:
    ldrb w4, [x1, x3]
    cmp w4, #'0'
    b.lo 3f
    cmp w4, #'9'
    b.hi 3f
    and w5, w4, #1
3:
    add x3, x3, #1
    cmp x3, x0
    b.lt 1b
    add w5, w5, #'0'
    strb w5, [x1]
    mov w4, #10
    strb w4, [x1,#1]
    mov x0, #1
    mov x2, #2
    mov x8, #64
    svc #0
    mov x0, #0
    mov x8, #93
    svc #0
2:
    mov x0, #1
    mov x8, #93
    svc #0
