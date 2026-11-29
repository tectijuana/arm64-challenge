.text
.global ordenar_tres
ordenar_tres:
    cmp x0,x1
    b.ge 1f
    mov x4,x0
    mov x0,x1
    mov x1,x4
1:
    cmp x1,x2
    b.ge 2f
    mov x4,x1
    mov x1,x2
    mov x2,x4
2:
    cmp x0,x1
    b.ge 3f
    mov x4,x0
    mov x0,x1
    mov x1,x4
3:
    stp x0,x1,[x3]
    str x2,[x3,#16]
    ret
