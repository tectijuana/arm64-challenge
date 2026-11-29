.text
.global copia
copia:
    str x1,[x2]
    cbz x1,2f
    add x2,x2,#8
1:
    ldrb w3,[x0],#1
    strb w3,[x2],#1
    subs x1,x1,#1
    b.ne 1b
2:
    ret
