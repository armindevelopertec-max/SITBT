'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Lock, Loader2 } from 'lucide-react';
import { Modal } from '@/componentes/iu/modal';
import { Entrada } from '@/componentes/iu/entrada';
import { Boton } from '@/componentes/iu/boton';
import { api } from '@/libreria/api';
import { mensajeDeError } from '@/libreria/utilidades';

interface Props {
  abierto: boolean;
  alCerrar: () => void;
}

export default function ModalCambiarContrasena({ abierto, alCerrar }: Props) {
  const [contrasenaActual, setContrasenaActual] = useState('');
  const [nuevaContrasena, setNuevaContrasena] = useState('');
  const [confirmarContrasena, setConfirmarContrasena] = useState('');
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const limpiar = () => {
    setContrasenaActual('');
    setNuevaContrasena('');
    setConfirmarContrasena('');
    setError(null);
    setExito(null);
    setCambiando(false);
  };

  const manejarCerrar = () => {
    limpiar();
    alCerrar();
  };

  const manejarEnvio = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setExito(null);

    if (!contrasenaActual || !nuevaContrasena || !confirmarContrasena) {
      setError('Completa todos los campos.');
      return;
    }
    if (nuevaContrasena.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (nuevaContrasena !== confirmarContrasena) {
      setError('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    if (contrasenaActual === nuevaContrasena) {
      setError('La nueva contraseña debe ser diferente a la actual.');
      return;
    }

    setCambiando(true);
    try {
      await api.post('/autenticacion/cambiar-contrasena', {
        contrasenaActual,
        nuevaContrasena,
      });
      setExito('Contraseña actualizada correctamente.');
      setContrasenaActual('');
      setNuevaContrasena('');
      setConfirmarContrasena('');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cambiar la contraseña.'));
    } finally {
      setCambiando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      alCerrar={manejarCerrar}
      titulo="Cambiar contraseña"
      descripcion="Actualiza tu contraseña de acceso"
      tamano="pequeno"
    >
      <form onSubmit={manejarEnvio} className="space-y-4">
        <Entrada
          etiqueta="Contraseña actual"
          type="password"
          value={contrasenaActual}
          onChange={(e) => setContrasenaActual(e.target.value)}
          autoComplete="current-password"
          placeholder="Ingresa tu contraseña actual"
        />
        <Entrada
          etiqueta="Nueva contraseña"
          type="password"
          value={nuevaContrasena}
          onChange={(e) => setNuevaContrasena(e.target.value)}
          autoComplete="new-password"
          placeholder="Mínimo 6 caracteres"
        />
        <Entrada
          etiqueta="Confirmar nueva contraseña"
          type="password"
          value={confirmarContrasena}
          onChange={(e) => setConfirmarContrasena(e.target.value)}
          autoComplete="new-password"
          placeholder="Repite la nueva contraseña"
        />

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-900/30 dark:text-red-300">
            {error}
          </div>
        )}
        {exito && (
          <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700 dark:border-green-900/40 dark:bg-green-900/30 dark:text-green-300">
            {exito}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Boton type="button" variante="contorno" onClick={manejarCerrar} disabled={cambiando}>
            Cerrar
          </Boton>
          <Boton type="submit" disabled={cambiando}>
            {cambiando ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Actualizando...
              </>
            ) : (
              <>
                <Lock className="mr-2 h-4 w-4" />
                Actualizar contraseña
              </>
            )}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
