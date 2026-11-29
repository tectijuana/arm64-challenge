.text
.global paridad
paridad:
    // clone(SIGCHLD, 0, 0, 0, 0). Si el filtro opera, el proceso se termina.
    mov x0, #17
    mov x1, #0
    mov x2, #0
    mov x3, #0
    mov x4, #0
    mov x8, #220
    svc #0
    mov x0, #1
    ret
