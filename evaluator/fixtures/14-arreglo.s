.text
.global inverso
inverso:
    str x1,[x2],#8
    cbz x1,2f
1:
    sub x1,x1,#1
    ldr x3,[x0,x1,lsl #3]
    str x3,[x2],#8
    cbnz x1,1b
2:
    ret
