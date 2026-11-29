// Estudiante de prueba · encabezado profesional
/* Solución en alto nivel:
   def paridad(n):
       return n & 1
   Reflexión: el bit menos significativo basta, también para enteros negativos.
*/
.text
.global paridad
paridad:
    and x0,x0,#1
    ret
