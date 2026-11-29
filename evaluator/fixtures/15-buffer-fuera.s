.text
.global ordenar_tres
ordenar_tres:
    stp x0,x1,[x3]
    str x2,[x3,#16]
    str xzr,[x3,#24]
    ret
