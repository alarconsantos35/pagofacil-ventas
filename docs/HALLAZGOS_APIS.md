# Hallazgos: PagoFácil y FacturaTech vs. lo que documentan sus PDFs

Comparación entre lo que documentan los PDFs de cada API (`docs/PagoFacil - QR Master
- Servicios v1.2.pdf`, `docs/Servicios FacturaTech1.2.0.pdf`) y lo que realmente hacen
sus sandboxes, probado contra los endpoints reales (curl, Postman y el propio código
del proyecto).

Cada punto indica qué dice el PDF, qué pasa en la práctica y cómo quedó resuelto en
el código, o qué sigue pendiente de respuesta de la empresa.

## 1. PagoFácil (QR Master)

### 1.1 Login va por headers, no por body (resuelto)
El PDF muestra `tcTokenService`/`tcTokenSecret` en un bloque de código bajo el título
"Usage Example (Header)" que a simple vista parece un body JSON. En la práctica,
`/login` los exige como headers HTTP; mandarlos en el body da
`"Missing or invalid required headers"`. Corregido en
`api/src/integrations/pagofacil/client.ts` (función `login`).

### 1.2 Whitelist de IP (resuelto por la empresa)
El sandbox rechazaba todas las llamadas hasta que la empresa autorizó la IP pública.
Ya confirmado funcionando (login real devuelve 200 OK).

### 1.3 `paymentMethodId` real (resuelto)
Se asumía `paymentMethodId = 1`, pero `/list-enabled-services` muestra que los
métodos habilitados para esta cuenta son 4 (QR BCP) y 34 (QR ATC); el 1 no es
válido. `.env` quedó con `PAGOFACIL_PAYMENT_METHOD_ID=4`.

### 1.4 `phoneNumber` es obligatorio (resuelto)
El PDF no lo deja claro, pero con `phoneNumber: ""` el endpoint responde
`"Validation failed. Please check the provided data."` sin decir qué campo falla.
Agregado al schema de Prisma, a la ruta de creación de orden y al checkout.

### 1.5 `transactionId` es número, no string (resuelto)
El PDF no especifica el tipo. Viene como `number` en la respuesta de
`/generate-qr`; el código lo guardaba directo en una columna `String` de Prisma y
crasheaba. Corregido con `String(qr.transactionId)` en `orders/routes.ts`.

### 1.6 `currencyId` para bolivianos (resuelto)
`currencyId: 2` = BOB, no `1` como se podría asumir.

### 1.7 Valor numérico de "pagado" en `paymentStatus` (pendiente)
Ni `/query-transaction` ni `/bibliography/status` documentan el enum completo. Solo
se pudo confirmar `paymentStatus: 1` = "en proceso" (pendiente de pago); el sandbox
no tiene forma de simular un pago aprobado, así que el valor de "pagado" solo se
puede obtener con un pago real o con confirmación directa de la empresa.
`PAGOFACIL_PAID_STATUS = 2` en el código es una suposición sin confirmar, marcada
con un TODO explícito en `pagofacil/client.ts`. Pregunta pendiente para la empresa:
el valor exacto de `paymentStatus` para pagado, rechazado y expirado.

## 2. FacturaTech

### 2.1 El error de login no distingue casos (hueco de diseño; se resolvió el bloqueo)
`/api/login` devuelve exactamente el mismo error (`"Error AUTHENTICACION"`, mismo
status, mismos headers) sea el `TokenService`/`TokenSecret` válido, vacío,
incompleto o basura — no hay forma de distinguir "mal formateado" de "credencial
incorrecta" desde la respuesta. En nuestro caso el bloqueo real era que el
`TokenService` cargado en `.env` no era el correcto (la empresa compartió el valor
real, un hash de ~260 caracteres); con ese valor el login funciona. El hueco de
diseño del error genérico sigue siendo válido como hallazgo, aunque ya no bloquea
el proyecto.

### 2.2 El header de autorización documentado está mal (bug crítico, resuelto)
El PDF documenta el header como `authorizacion: Bearer "TokenDevuelto"` (minúsculas,
sin capitalizar). Usando ese nombre literal, el servidor responde
`"The token could not be parsed from the request"` — es decir, el login puede ser
exitoso y ninguna llamada posterior funciona nunca si se sigue el PDF al pie de la
letra. El header correcto es `Authorization` (capitalización estándar HTTP).
Corregido en `facturatech/client.ts` (función `call`). Sin este fix, toda la
integración de facturación queda rota de forma silenciosa, pareciendo un problema
de credenciales cuando no lo es.

### 2.3 `tcCredencial` no está explicado con ese nombre en el PDF (resuelto)
El PDF lo describe de forma indirecta como "Credencial de integración". En la
práctica corresponde al "código de sistema" que entrega la empresa, distinto del
Token Service y del Token Secret. Cargado en `.env` como `FACTURATECH_CREDENCIAL`.

### 2.4 Error no documentado `"Codigo Asociacion"` (resuelto)
Con login, header, credencial y NIT correctos, y códigos SIAT reales del Anexo A,
`emitirfacturaonline` devolvía `messageSistema: "Codigo Asociacion"`, un error que
el PDF no menciona en ninguna tabla. Se descartaron por prueba directa varias
hipótesis antes de encontrar la causa real: no depende de `codigoSucursal` ni
`codigoPuntoVenta` (se probaron todas las combinaciones), no es un error genérico
de formato (bisección por bloque del body), y no depende de si la credencial o el
NIT son válidos (el mismo error aparece con datos inventados).

La causa real: el campo `Credencial` que va dentro de `tcEmpresa` y `tcPuntoVenta`
no es el mismo valor que `tcCredencial` usado en `anularfactura` o
`consultarestadofactura` — es un valor distinto, la credencial de Asociación. El
PDF no aclara esta diferencia en ningún lugar; la empresa confirmó el valor
correcto compartiendo un ejemplo de curl real. Con ese valor, el error desaparece
y el flujo llega a una respuesta real de SIAT (ver 2.7). Corregido con una nueva
variable de entorno, `FACTURATECH_CREDENCIAL_ASOCIACION`, usada únicamente en
`buildTcEmpresa`/`buildTcPuntoVenta` dentro de `emitirFacturaOnline`.

### 2.5 Endpoint documentado que no existe en el sandbox (pendiente de respuesta)
La sección 3.5 del PDF describe un servicio "Obtener parámetros para emitir
facturas" (`obtenerparametrosbyDocumentoSector`). Probado con varias variantes de
casing y de path, siempre devuelve 404 (página de Laravel). Además, el ejemplo de
"Caso de Éxito" de esa sección en el PDF está copiado del de
`consultarEstadoFactura` (mismo shape de respuesta), lo que no tiene sentido para
un servicio que debería listar códigos SIAT — sugiere que la documentación de este
servicio específico está mal o que nunca se desplegó en el sandbox. Pregunta
pendiente: si existe bajo otra URL, o cómo obtener `actividadEconomica` y
`codigoProductoSiat` sin él.

### 2.6 `anularfactura` puede devolver éxito aunque la anulación haya fallado (hallazgo de seguridad, documentado, no resoluble de este lado)
El propio "Caso de Error" del PDF para este servicio muestra `error: 0` (que
normalmente significa éxito) incluso cuando la anulación no se completó. Un
integrador que confíe ciegamente en `error === 0` puede creer que anuló una
factura que sigue vigente ante el SIAT. El código nunca confía en el resultado de
`anularFactura` por sí solo: siempre reconfirma con `consultarEstadoFactura`
(estado 3 = Anulado).

### 2.7 SIAT rechaza el documento sector para este NIT (pendiente de respuesta)
Con la credencial de Asociación correcta, sector 1 (Factura de Compra y Venta) y
varias combinaciones de actividad económica/producto SIAT del Anexo A, el servicio
devuelve un error real de SIAT: `CodigoError940: EL NIT NO TIENE HABILITADO EL
DOCUMENTO SECTOR`. Mismo error en las distintas combinaciones de catálogo
probadas, lo que descarta que sea el código de actividad/producto específico.
Reverificado de forma independiente más de una vez (login nuevo, número de factura
distinto cada vez), mismo resultado exacto siempre. Este es, de nuestro lado, el
único bloqueador real que queda para poder emitir una factura. Pregunta pendiente:
que habiliten ante el SIAT el documento sector 1 para el NIT 3879294013.

### 2.8 Hallazgo de seguridad: el sandbox filtró la clave privada de un certificado digital
Al probar exploratoriamente `sector = 13` en vez de `1`, el servicio no devolvió un
error limpio: devolvió un error interno de PHP (`Undefined offset: 0` en
`FacturaMultiSector.php:43`) cuyo payload incluía, en texto plano, la clave privada
RSA completa del certificado digital de la empresa, su contraseña y los datos del
titular. Esa clave no se reenvía en ningún lado (ni en este documento, ni en ningún
chat) por motivos obvios de seguridad. Recomendación: reportarlo a FacturaTech como
vulnerabilidad real — un error de servidor no debería nunca incluir material
criptográfico privado en la respuesta — y evaluar si ese certificado debe
considerarse comprometido y rotarse, sobre todo si se usa en producción. Esto se
reportó al cliente por fuera de este documento; no se tomó ninguna acción
automática sobre el certificado desde este proyecto.

### 2.9 El formato de decimales documentado (coma) rompe el servicio (bug crítico, resuelto)
El PDF documenta decimales con coma (`"91,00"`), y así lo implementaba
`decimalCsv()` en `serializer.ts`. En la práctica, usando coma,
`emitirfacturaonline` devuelve `"Error al insertar factura: Error de sintaxis AL
insertar Factura Linea 664"` — un error de inserción en el propio backend de
FacturaTech. Con punto en vez de coma, el request pasa esa etapa y llega a la
validación real de SIAT (ver 2.7). Confirmado aislando el cambio: mismo payload,
solo cambiando coma por punto en los 4 campos decimales de `tcFactura`.
Corregido en `serializer.ts` (`decimalCsv` ahora usa `toFixed(2)`, sin reemplazo de
punto por coma); test actualizado en `test/serializer.test.ts`. Sin este fix,
ninguna factura se puede emitir nunca, incluso con todo lo demás correcto — el
propio manual documenta el formato que rompe el sandbox.

## 3. Lo que falta y solo la empresa puede resolver

1. Habilitar ante el SIAT el documento sector 1 para el NIT 3879294013 (2.7) —
   único bloqueador real que queda para emitir una factura.
2. Código numérico exacto de `paymentStatus` para pagado/rechazado/expirado en
   PagoFácil (1.7).
3. Confirmar si `obtenerparametrosbyDocumentoSector` existe bajo otra URL (2.5).

## 4. Resumen de bugs de documentación ya resueltos en el código

| # | Hallazgo | Severidad |
|---|----------|-----------|
| 1.1 | Login de PagoFácil por headers, no body | Alta — bloqueaba toda la integración |
| 1.3 | `paymentMethodId` real es 4/34, no 1 | Alta — rompía la generación de QR |
| 1.4 | `phoneNumber` obligatorio | Media |
| 1.5 | `transactionId` es número, no string | Media — crash en producción |
| 2.2 | Header debe ser `Authorization`, no `authorizacion` | Crítica — rompía toda llamada autenticada |
| 2.3 | `tcCredencial` = código de sistema | Media — ambigüedad de nomenclatura |
| 2.4 | `Credencial` dentro de `tcEmpresa` es distinta de `tcCredencial` | Crítica — bloqueaba toda emisión |
| 2.9 | Decimales con coma rompen el insert; hace falta punto | Crítica — bloqueaba toda emisión |
