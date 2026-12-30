'use client';

export interface DatosCredencialUsuario {
  estudiante: string;
  ci: string;
  contrasena: string | null;
}

interface Props {
  datos: DatosCredencialUsuario;
}

function Campo({ etiqueta, valor, grande }: { etiqueta: string; valor: string; grande?: boolean }) {
  return (
    <div style={{ marginBottom: 14, textAlign: 'center' }}>
      <div style={{ fontSize: 9, fontWeight: 700, color: '#333', textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {etiqueta}
      </div>
      <div
        style={{
          fontSize: grande ? 21 : 16,
          fontWeight: 800,
          color: grande ? '#14213d' : '#111',
          letterSpacing: grande ? 1 : 0,
          overflowWrap: 'anywhere',
        }}
      >
        {valor || '—'}
      </div>
    </div>
  );
}

/**
 * Credencial de acceso al portal del estudiante para imprimir/dar al estudiante.
 * Todos los estilos son inline: la vista previa del modal y la impresión son
 * el mismo documento (igual que la boleta), sin depender de Tailwind.
 * El usuario de ingreso es el CI; la contraseña temporal se muestra una sola vez.
 */
export function CredencialUsuarioPortal({ datos }: Props) {
  return (
    <div
      style={{
        width: '150mm',
        maxWidth: '100%',
        margin: '0 auto',
        border: '1.5px solid #14213d',
        borderRadius: 8,
        padding: '7mm',
        background: '#fff',
        fontFamily: 'Arial, Helvetica, sans-serif',
        boxSizing: 'border-box',
      }}
    >
      <Campo etiqueta="Estudiante" valor={datos.estudiante} />
      <Campo etiqueta="Usuario de ingreso (su CI)" valor={datos.ci} grande />

      {datos.contrasena ? (
        <>
          <div style={{ marginBottom: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: '#333', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Contraseña temporal
            </div>
            <div
              style={{
                fontFamily: 'monospace',
                fontSize: 24,
                fontWeight: 800,
                letterSpacing: 2,
                color: '#14213d',
                overflowWrap: 'anywhere',
              }}
            >
              {datos.contrasena}
            </div>
          </div>
          <p style={{ fontSize: 12, color: '#92400e', textAlign: 'center', margin: '6px 0 0' }}>
            ⚠️ Cambie esta contraseña al iniciar sesión y no la comparta con nadie.
          </p>
        </>
      ) : (
        <p style={{ fontSize: 12, color: '#333', textAlign: 'center', margin: '6px 0 0' }}>
          Este estudiante ya activó su cuenta: no se generó una nueva contraseña. Debe ingresar con la
          contraseña que ya cambió o solicitar restablecimiento en secretaría.
        </p>
      )}

      <div style={{ marginTop: 18, fontSize: 10, color: '#777', textAlign: 'center' }}>
        Ingrese con su CI y la contraseña temporal en el portal institucional, y cámbiela en el primer ingreso.
      </div>
    </div>
  );
}
