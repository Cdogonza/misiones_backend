export const VALORES_OFICINAS = [
    'Sala I',
    'Sala II',
    'Sala III',
    'Sala IV',
    'Sala V (informatica)',
    'Sala V (telefonia)',
    'Rec. y Entrega',
    'Inspecciones',
    'Adquisiciones',
    'Misiones',
    'Deposito Base',
    'Jefe de Seccion Mant.',
    'Jefe de Seccion Abast.',
    'Cte. de Ca.',
    '2do Jefe',
    'Jefe'
] as const;

export type Oficina = (typeof VALORES_OFICINAS)[number];

export const OFICINAS_AUTORIZADAS_INSPECCIONES = [
    'Cte. de Ca.',
    'Jefe de Seccion Abast.',
    'Jefe',
    '2do Jefe',
    'Jefe de Seccion Mant.',
    'Inspecciones',
] as const;

export const OFICINAS_JEFATURA_INFORMES = [
    'Jefe',
    '2do Jefe',
    'Cte. de Ca.',
    'Jefe de Seccion Abast.',
    'Jefe de Seccion Mant.',
] as const;
