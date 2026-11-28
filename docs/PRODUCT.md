# Dirección de producto

Objetivo: un cliente gratuito, local y extensible que destaque por claridad, migración honesta y comparación entre entornos. No atribuir exclusividad a funciones que ya existen en otros clientes.

## Evidencia consultada — 27 de noviembre de 2026

| Producto | Evidencia | Implicación para Rivest |
| --- | --- | --- |
| Postman | [Sus planes de 2026 incluyen ejecuciones manuales ilimitadas](https://learning.postman.com/docs/billing/resource-usage/) | Un runner ilimitado es una base competitiva, no una novedad exclusiva. |
| Thunder Client | [Variables globales y locales reservadas a planes de pago](https://docs.thunderclient.com/features/environments) | Ofrecerlas gratis, con origen visible y overrides privados. |
| Thunder Client | [Importa múltiples formatos y exporta Thunder/Postman/OpenAPI](https://docs.thunderclient.com/features/import) | La portabilidad debe ser bidireccional, con avisos sobre datos incompatibles. |
| Bruno | [Offline, archivos locales, Git, testing y CLI](https://blog.usebruno.com/bruno-tutorial) | Offline y Git no bastan como propuesta diferenciadora. |
| Insomnia | [Distingue JSON v4 y YAML v5](https://developer.konghq.com/insomnia/import-export/) | Mostrar exactamente qué versión se migra; no prometer soporte universal. |

## Ventajas que explorar

1. **Entornos explicables:** resolución de cada variable con origen, conflicto, dependencia y valor efectivo. El inspector inicial ya funciona; faltan variables anidadas y scopes de colección/petición.
2. **Migración verificable:** informe de pérdidas y comparación antes/después, conservación del archivo original y fixtures reales de cada herramienta. La vista previa y las advertencias iniciales ya funcionan.
3. **Comparación entre entornos:** una misma petición contra entornos elegidos, diff semántico y tiempos, con campos volátiles ignorables. Ya existe el diff de respuestas; la matriz de ejecución es una fase posterior.
4. **Reproducción portable:** exportar un caso con petición, respuesta, checks y variables redactadas que otra persona pueda repetir sin cuenta. Pendiente.
5. **Diagnóstico determinista:** detectar variables faltantes, diferencias de headers, Content-Type incompatible y causas frecuentes de errores sin requerir IA ni un servicio externo. Validación básica implementada; diagnóstico avanzado pendiente.
6. **Visor de datos útil:** tablas para arrays JSON, búsqueda por JSONPath, filtros, copiado de rutas y exportación CSV. Pendiente.

## Fases siguientes

| Prioridad | Entregable | Criterio de aceptación |
| --- | --- | --- |
| P0 | Persistencia nativa SQLite y backups | Recuperación tras reinicio, migraciones versionadas y restauración verificada. |
| P0 | Bóveda local con credenciales del sistema | Sin secretos en exports, logs o archivos Git; bloqueo y desbloqueo comprobados. |
| P0 | Compatibilidad de migración real | Fixtures de Postman/Thunder/Insomnia actuales, informes de datos no migrables y preservación de carpetas/auth heredada. |
| P1 | Runner y checks visuales | Iteraciones JSON/CSV, estado/latencia/JSONPath/schema, cancelación y reportes JUnit/HTML/JSON sin cuotas. |
| P1 | Matriz de entornos y diff | Comparar estados, headers, campos y tiempos; ignorar rutas seleccionadas; concurrencia configurable. |
| P1 | Archivos versionables y CLI | Un archivo por petición, secretos fuera del repositorio, diff estable y ejecución en CI. |
| P1 | OAuth2 y cuerpos completos | PKCE, refresh, cookies, multipart y cargas de archivos con progreso. |
| P2 | OpenAPI completo e Insomnia v5/Bruno | YAML, referencias locales, ejemplos, schemas y pruebas contra clientes reales. |
| P2 | Protocolos adicionales | GraphQL con explorador, WebSocket/SSE, después gRPC/protobuf. |
| P2 | Mock local y contrato | Respuestas reproducibles, latencia configurable y detección de incompatibilidades de esquema. |
| P2 | Interfaz avanzada | Paneles redimensionables, paleta de comandos, shortcuts configurables, perfiles de layout y accesibilidad auditada. |
| P3 | Extensiones y colaboración opcional | API de plugins aislada, sincronización autoalojada y permisos explícitos. |

El núcleo permanece gratuito. No se necesitan servicios de IA para las funciones básicas. Los servicios externos opcionales deben usar credenciales del usuario y mostrar su coste antes de habilitarse.
