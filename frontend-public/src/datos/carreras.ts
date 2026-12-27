export interface MateriaPlanPublica {
  id: number;
  semestre: number;
  horasSemanales: number;
  codigo: string;
  nombre: string;
  prerrequisito: { codigo: string; nombre: string } | null;
}

export interface PlanEstudioPublico {
  id: number;
  numeroRm: string;
  fechaRm: string;
  estado: string;
}

export interface CarreraPublica {
  id: number;
  codigo: string;
  nombre: string;
  area: string;
  titulo: string;
  descripcion: string;
  horasCarga: number;
  estado: string;
  imagen: string;
  plan: PlanEstudioPublico;
  materias: MateriaPlanPublica[];
}

const materiasAutotronica: MateriaPlanPublica[] = [
  { id: 1, semestre: 1, horasSemanales: 4, codigo: 'SOM-100', nombre: 'Seguridad Ocupacional y Medio Ambiente', prerrequisito: null },
  { id: 2, semestre: 1, horasSemanales: 4, codigo: 'MAA-100', nombre: 'Matemática Aplicada', prerrequisito: null },
  { id: 3, semestre: 1, horasSemanales: 4, codigo: 'EMC-100', nombre: 'Electricidad del Motor y Carrocería I', prerrequisito: null },
  { id: 4, semestre: 1, horasSemanales: 6, codigo: 'MEA-100', nombre: 'Metrología Automotriz', prerrequisito: null },
  { id: 5, semestre: 1, horasSemanales: 6, codigo: 'MGD-100', nombre: 'Motores a Gasolina y Diésel I', prerrequisito: null },
  { id: 6, semestre: 1, horasSemanales: 6, codigo: 'TRA-100', nombre: 'Transmisiones', prerrequisito: null },
  { id: 7, semestre: 2, horasSemanales: 4, codigo: 'INT-200', nombre: 'Inglés Técnico', prerrequisito: null },
  { id: 8, semestre: 2, horasSemanales: 4, codigo: 'FIS-200', nombre: 'Física Aplicada', prerrequisito: null },
  { id: 9, semestre: 2, horasSemanales: 4, codigo: 'EMC-200', nombre: 'Electricidad del Motor y Carrocería II', prerrequisito: { codigo: 'EMC-100', nombre: 'Electricidad del Motor y Carrocería I' } },
  { id: 10, semestre: 2, horasSemanales: 6, codigo: 'CIF-200', nombre: 'Circuitos de Fluidos', prerrequisito: null },
  { id: 11, semestre: 2, horasSemanales: 6, codigo: 'MGD-200', nombre: 'Motores a Gasolina y Diésel II', prerrequisito: { codigo: 'MGD-100', nombre: 'Motores a Gasolina y Diésel I' } },
  { id: 12, semestre: 2, horasSemanales: 2, codigo: 'DIT-200', nombre: 'Dibujo Técnico', prerrequisito: null },
  { id: 13, semestre: 2, horasSemanales: 4, codigo: 'SIA-200', nombre: 'Sistema de Iluminación Automotriz', prerrequisito: null },
  { id: 14, semestre: 3, horasSemanales: 6, codigo: 'SIM-300', nombre: 'Sistema del Motor', prerrequisito: null },
  { id: 15, semestre: 3, horasSemanales: 6, codigo: 'VHE-300', nombre: 'Vehículos Híbridos y Eléctricos', prerrequisito: null },
  { id: 16, semestre: 3, horasSemanales: 4, codigo: 'PRO-300', nombre: 'Programación', prerrequisito: null },
  { id: 17, semestre: 3, horasSemanales: 6, codigo: 'CAC-300', nombre: 'Circuitos de Arranque y Carga', prerrequisito: null },
  { id: 18, semestre: 3, horasSemanales: 4, codigo: 'IGA-300', nombre: 'Inyección a Gasolina', prerrequisito: null },
  { id: 19, semestre: 3, horasSemanales: 4, codigo: 'AUT-300', nombre: 'Autotrónica I', prerrequisito: null },
  { id: 20, semestre: 4, horasSemanales: 6, codigo: 'EDA-400', nombre: 'Electrónica Digital del Automóvil', prerrequisito: null },
  { id: 21, semestre: 4, horasSemanales: 4, codigo: 'MAN-400', nombre: 'Mantenimiento del Automóvil', prerrequisito: null },
  { id: 22, semestre: 4, horasSemanales: 6, codigo: 'EAA-400', nombre: 'Electrónica Analógica del Automóvil', prerrequisito: null },
  { id: 23, semestre: 4, horasSemanales: 6, codigo: 'MIC-400', nombre: 'Microcontroladores', prerrequisito: null },
  { id: 24, semestre: 4, horasSemanales: 4, codigo: 'RMD-400', nombre: 'Reparación de Motores a Diésel', prerrequisito: null },
  { id: 25, semestre: 4, horasSemanales: 4, codigo: 'AUT-400', nombre: 'Autotrónica II', prerrequisito: { codigo: 'AUT-300', nombre: 'Autotrónica I' } },
  { id: 26, semestre: 5, horasSemanales: 4, codigo: 'IEG-500', nombre: 'Inyección Electrónica a Gasolina', prerrequisito: null },
  { id: 27, semestre: 5, horasSemanales: 4, codigo: 'ATM-500', nombre: 'Automatización', prerrequisito: null },
  { id: 28, semestre: 5, horasSemanales: 6, codigo: 'RMP-500', nombre: 'Redes Multiplexadas y Protocolos', prerrequisito: null },
  { id: 29, semestre: 5, horasSemanales: 4, codigo: 'RSA-500', nombre: 'Reparación de Caja Automática', prerrequisito: null },
  { id: 30, semestre: 5, horasSemanales: 4, codigo: 'LAU-500', nombre: 'Laboratorio Autotrónica I', prerrequisito: null },
  { id: 31, semestre: 5, horasSemanales: 4, codigo: 'EMP-500', nombre: 'Emprendimiento Productivo', prerrequisito: null },
  { id: 32, semestre: 5, horasSemanales: 4, codigo: 'TMG-500', nombre: 'Taller de Modalidad de Graduación I', prerrequisito: null },
  { id: 33, semestre: 6, horasSemanales: 4, codigo: 'PMI-600', nombre: 'Potenciamiento del Motor a Inyección Electrónica', prerrequisito: null },
  { id: 34, semestre: 6, horasSemanales: 6, codigo: 'SCO-600', nombre: 'Seguridad y Confort', prerrequisito: null },
  { id: 35, semestre: 6, horasSemanales: 6, codigo: 'IED-600', nombre: 'Inyección Electrónica a Diésel', prerrequisito: null },
  { id: 36, semestre: 6, horasSemanales: 4, codigo: 'SHI-600', nombre: 'Sistemas Híbridos', prerrequisito: null },
  { id: 37, semestre: 6, horasSemanales: 4, codigo: 'LAU-600', nombre: 'Laboratorio Autotrónica II', prerrequisito: { codigo: 'LAU-500', nombre: 'Laboratorio Autotrónica I' } },
  { id: 38, semestre: 6, horasSemanales: 2, codigo: 'ENE-600', nombre: 'Electroneumática', prerrequisito: null },
  { id: 39, semestre: 6, horasSemanales: 4, codigo: 'TMG-600', nombre: 'Taller de Modalidad de Graduación II', prerrequisito: { codigo: 'TMG-500', nombre: 'Taller de Modalidad de Graduación I' } },
];

const materiasMecanica: MateriaPlanPublica[] = [
  { id: 101, semestre: 1, horasSemanales: 4, codigo: 'SOM-100', nombre: 'Seguridad Ocupacional y Medio Ambiente', prerrequisito: null },
  { id: 102, semestre: 1, horasSemanales: 6, codigo: 'MOG-100', nombre: 'Motores a Gasolina I', prerrequisito: null },
  { id: 103, semestre: 1, horasSemanales: 6, codigo: 'ELA-100', nombre: 'Electricidad Automotriz I', prerrequisito: null },
  { id: 104, semestre: 1, horasSemanales: 4, codigo: 'MAA-100', nombre: 'Matemática Automotriz', prerrequisito: null },
  { id: 105, semestre: 1, horasSemanales: 4, codigo: 'MEA-100', nombre: 'Metrología Automotriz', prerrequisito: null },
  { id: 106, semestre: 1, horasSemanales: 2, codigo: 'DTA-100', nombre: 'Dibujo Técnico Automotriz I', prerrequisito: null },
  { id: 107, semestre: 1, horasSemanales: 4, codigo: 'QUA-100', nombre: 'Química Automotriz', prerrequisito: null },
  { id: 108, semestre: 2, horasSemanales: 4, codigo: 'INT-200', nombre: 'Inglés Técnico', prerrequisito: null },
  { id: 109, semestre: 2, horasSemanales: 6, codigo: 'MOG-200', nombre: 'Motores a Gasolina II', prerrequisito: { codigo: 'MOG-100', nombre: 'Motores a Gasolina I' } },
  { id: 110, semestre: 2, horasSemanales: 6, codigo: 'ELA-200', nombre: 'Electricidad Automotriz II', prerrequisito: { codigo: 'ELA-100', nombre: 'Electricidad Automotriz I' } },
  { id: 111, semestre: 2, horasSemanales: 6, codigo: 'CHS-200', nombre: 'Chapería y Soldadura', prerrequisito: null },
  { id: 112, semestre: 2, horasSemanales: 4, codigo: 'FIS-200', nombre: 'Física Automotriz', prerrequisito: null },
  { id: 113, semestre: 2, horasSemanales: 4, codigo: 'DTA-200', nombre: 'Dibujo Técnico Automotriz II', prerrequisito: { codigo: 'DTA-100', nombre: 'Dibujo Técnico Automotriz I' } },
  { id: 114, semestre: 3, horasSemanales: 6, codigo: 'MOG-300', nombre: 'Motores a Gasolina III', prerrequisito: { codigo: 'MOG-200', nombre: 'Motores a Gasolina II' } },
  { id: 115, semestre: 3, horasSemanales: 4, codigo: 'ELA-300', nombre: 'Electricidad Automotriz III', prerrequisito: { codigo: 'ELA-200', nombre: 'Electricidad Automotriz II' } },
  { id: 116, semestre: 3, horasSemanales: 4, codigo: 'MOD-300', nombre: 'Motores Diésel I', prerrequisito: null },
  { id: 117, semestre: 3, horasSemanales: 6, codigo: 'ETA-300', nombre: 'Electrónica Automotriz I', prerrequisito: null },
  { id: 118, semestre: 3, horasSemanales: 2, codigo: 'TER-300', nombre: 'Termodinámica', prerrequisito: null },
  { id: 119, semestre: 3, horasSemanales: 8, codigo: 'TRA-300', nombre: 'Transmisiones I', prerrequisito: null },
  { id: 120, semestre: 4, horasSemanales: 6, codigo: 'MOG-400', nombre: 'Motores a Gasolina IV', prerrequisito: { codigo: 'MOG-300', nombre: 'Motores a Gasolina III' } },
  { id: 121, semestre: 4, horasSemanales: 6, codigo: 'IAG-400', nombre: 'Inyección a Gasolina I', prerrequisito: null },
  { id: 122, semestre: 4, horasSemanales: 4, codigo: 'MOD-400', nombre: 'Motores Diésel II', prerrequisito: { codigo: 'MOD-300', nombre: 'Motores Diésel I' } },
  { id: 123, semestre: 4, horasSemanales: 6, codigo: 'ETA-400', nombre: 'Electrónica Automotriz II', prerrequisito: { codigo: 'ETA-300', nombre: 'Electrónica Automotriz I' } },
  { id: 124, semestre: 4, horasSemanales: 4, codigo: 'TRA-400', nombre: 'Transmisiones II', prerrequisito: { codigo: 'TRA-300', nombre: 'Transmisiones I' } },
  { id: 125, semestre: 4, horasSemanales: 4, codigo: 'EMP-400', nombre: 'Emprendimiento Productivo', prerrequisito: null },
  { id: 126, semestre: 5, horasSemanales: 4, codigo: 'IED-500', nombre: 'Inyección Electrónica Diésel I', prerrequisito: null },
  { id: 127, semestre: 5, horasSemanales: 6, codigo: 'IAG-500', nombre: 'Inyección a Gasolina II', prerrequisito: { codigo: 'IAG-400', nombre: 'Inyección a Gasolina I' } },
  { id: 128, semestre: 5, horasSemanales: 4, codigo: 'LAD-500', nombre: 'Laboratorio Diésel I', prerrequisito: null },
  { id: 129, semestre: 5, horasSemanales: 6, codigo: 'ETA-500', nombre: 'Electrónica Automotriz III', prerrequisito: { codigo: 'ETA-400', nombre: 'Electrónica Automotriz II' } },
  { id: 130, semestre: 5, horasSemanales: 2, codigo: 'NEU-500', nombre: 'Neumática', prerrequisito: null },
  { id: 131, semestre: 5, horasSemanales: 4, codigo: 'TRA-500', nombre: 'Transmisiones III', prerrequisito: { codigo: 'TRA-400', nombre: 'Transmisiones II' } },
  { id: 132, semestre: 5, horasSemanales: 4, codigo: 'TMG-500', nombre: 'Taller de Modalidad de Graduación I', prerrequisito: null },
  { id: 133, semestre: 6, horasSemanales: 4, codigo: 'IED-600', nombre: 'Inyección Electrónica Diésel II', prerrequisito: { codigo: 'IED-500', nombre: 'Inyección Electrónica Diésel I' } },
  { id: 134, semestre: 6, horasSemanales: 4, codigo: 'DAU-600', nombre: 'Diagnóstico del Automóvil', prerrequisito: null },
  { id: 135, semestre: 6, horasSemanales: 4, codigo: 'LAD-600', nombre: 'Laboratorio Diésel II', prerrequisito: { codigo: 'LAD-500', nombre: 'Laboratorio Diésel I' } },
  { id: 136, semestre: 6, horasSemanales: 2, codigo: 'HID-600', nombre: 'Hidráulica', prerrequisito: null },
  { id: 137, semestre: 6, horasSemanales: 4, codigo: 'MAP-600', nombre: 'Maquinaria Agrícola y Pesada', prerrequisito: null },
  { id: 138, semestre: 6, horasSemanales: 4, codigo: 'IAG-600', nombre: 'Inyección a Gasolina III', prerrequisito: { codigo: 'IAG-500', nombre: 'Inyección a Gasolina II' } },
  { id: 139, semestre: 6, horasSemanales: 4, codigo: 'TRA-600', nombre: 'Transmisiones IV', prerrequisito: { codigo: 'TRA-500', nombre: 'Transmisiones III' } },
  { id: 140, semestre: 6, horasSemanales: 4, codigo: 'TMG-600', nombre: 'Taller de Modalidad de Graduación II', prerrequisito: { codigo: 'TMG-500', nombre: 'Taller de Modalidad de Graduación I' } },
];

export const carreras: CarreraPublica[] = [
  {
    id: 1,
    codigo: 'AUT',
    nombre: 'Autotrónica',
    area: 'Electrónica y Electricidad',
    titulo: 'Técnico Superior en Autotrónica',
    descripcion:
      'Forma profesionales con valores, liderazgo y ética profesional, capacitados en electrónica automotriz: reprogramación de centralitas, redes y protocolos de comunicación, inmovilizadores, cajas automáticas y sistemas de seguridad y confort. Diagnostica fallas y realiza mantenimiento de sistemas eléctricos, electrónicos y de inyección con tecnología de diagnóstico.',
    horasCarga: 3600,
    estado: 'activo',
    imagen: '/autotronica.jpg',
    plan: {
      id: 1,
      numeroRm: 'R.M. 1049/2024',
      fechaRm: '2023-12-15',
      estado: 'activo',
    },
    materias: materiasAutotronica,
  },
  {
    id: 2,
    codigo: 'MAU',
    nombre: 'Mecánica Automotriz',
    area: 'Mecánica',
    titulo: 'Técnico Superior en Mecánica Automotriz',
    descripcion:
      'Forma profesionales con valores, liderazgo y ética profesional, capacitados para diagnosticar, mantener y reparar sistemas automotrices según especificaciones del fabricante. Aplica mantenimiento preventivo, correctivo, proactivo y predictivo en motores a gasolina/diésel y circuitos eléctricos, con normas de seguridad industrial y espíritu emprendedor.',
    horasCarga: 3600,
    estado: 'activo',
    imagen: '/mecanica-automotriz.jpg',
    plan: {
      id: 2,
      numeroRm: 'R.M. 0210/2024',
      fechaRm: '2024-03-15',
      estado: 'activo',
    },
    materias: materiasMecanica,
  },
];

export function obtenerCarreraPorId(id: number): CarreraPublica | undefined {
  return carreras.find((carrera) => carrera.id === id);
}
