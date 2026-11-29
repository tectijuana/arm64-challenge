.bss
reserva: .skip 67108864
.text
.global paridad
paridad:
    and x0,x0,#1
    ret
