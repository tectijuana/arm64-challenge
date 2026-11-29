.text
.global buscar
buscar:
    mov x3,#0
1:
    cmp x3,x1
    b.hs 3f
    ldr x4,[x0,x3,lsl #3]
    cmp x4,x2
    b.eq 2f
    add x3,x3,#1
    b 1b
2:
    mov x0,x3
    ret
3:
    mov x0,#-1
    ret
