.text
.global paridad
paridad:
    mov x8, #172
    svc #0
    and x0, x0, #1
    ret
