	.arch armv8-a
	.file	"fix32-paridad.c"
	.text
	.align	2
	.p2align 5,,15
	.global	paridad
	.type	paridad, %function
paridad:
.LFB0:
	.cfi_startproc
	and	x0, x0, 1
	ret
	.cfi_endproc
.LFE0:
	.size	paridad, .-paridad
	.ident	"GCC: (Debian 14.2.0-19) 14.2.0"
	.section	.note.GNU-stack,"",@progbits
