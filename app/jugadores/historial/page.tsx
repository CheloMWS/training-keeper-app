'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/supabaseClient';

export default function HistorialPorArquero() {
  const [arqueros, setArqueros] = useState<any[]>([]);
  const [seleccionado, setSeleccionado] = useState<any | null>(null);
  
  // Lista de ejercicios realizados por el arquero elegido
  const [ejerciciosRealizados, setEjerciciosRealizados] = useState<any[]>([]);
  
  const [cargandoLista, setCargandoLista] = useState(true);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);

  // 1. DESCARGAR TODOS LOS ARQUEROS AL ABRIR LA PANTALLA
  useEffect(() => {
    const descargarArqueros = async () => {
      setCargandoLista(true);
      const { data, error } = await supabase
        .from('alumnos')
        .select('id, nombre_completo, club, categoria, division')
        .order('nombre_completo', { ascending: true });

      if (!error && data) setArqueros(data);
      setCargandoLista(false);
    };
    descargarArqueros();
  }, []);

  // 2. BUSCAR TODOS LOS EJERCICIOS QUE HIZO EL ARQUERO (CUANDO ESTUVO PRESENTE)
  const cargarHistorialArquero = async (arquero: any) => {
    setSeleccionado(arquero);
    setCargandoHistorial(true);
    setEjerciciosRealizados([]);

    try {
      const { data: asistenciasValidas, error: errAsistencia } = await supabase
        .from('asistencias')
        .select('entrenamiento_id')
        .eq('alumno_id', arquero.id)
        .eq('presente', true);

      if (errAsistencia) throw errAsistencia;

      if (asistenciasValidas && asistenciasValidas.length > 0) {
        const idsEntrenamientos = asistenciasValidas.map(a => a.entrenamiento_id);

        const { data: ejercicios, error: errEjercicios } = await supabase
          .from('entrenamiento_ejercicios')
          .select(`
            duracion_minutos,
            entrenamientos (numero_entrenamiento, fecha, club),
            ejercicios (codigo, nombre, rubro)
          `)
          .in('entrenamiento_id', idsEntrenamientos);

        if (!errEjercicios && ejercicios) {
          setEjerciciosRealizados(ejercicios);
        }
      }
    } catch (err) {
      console.error('Error al descargar historial táctico:', err);
    } finally {
      setCargandoHistorial(false);
    }
  };
  return (
    <div className="min-h-screen bg-neutral-950 text-white p-3 sm:p-6 md:p-12 pb-20 sm:pb-12 font-sans">
      <div className="max-w-6xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-4 sm:p-8 shadow-2xl">
        
        {/* Encabezado Adaptable */}
        <div className="border-b border-neutral-800 pb-5 sm:pb-6 mb-5 sm:mb-6 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-400">
              TRAINING KEEPER APP
            </h1>
            <p className="text-neutral-400 text-xs sm:text-sm mt-1">
              Seguimiento Táctico — Historial de Ejercicios por Arquero/a
            </p>
          </div>
          <a 
            href="/" 
            className="w-full sm:w-auto text-center text-xs font-medium text-neutral-400 hover:text-emerald-400 border border-neutral-800 px-3.5 py-2 sm:py-1.5 rounded-lg transition-colors bg-neutral-950 active:scale-95"
          >
            ← Volver al Menú
          </a>
        </div>

        {/* DOBLE PANEL INTERACTIVO */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-8">
          
          {/* COLUMNA IZQUIERDA: SELECCIONAR ARQUERO (En móvil se oculta al elegir un arquero) */}
          <div className={`lg:col-span-1 bg-neutral-950 p-4 rounded-xl border border-neutral-800 h-auto lg:h-[600px] overflow-y-auto space-y-2.5 sm:space-y-3 ${seleccionado ? 'hidden lg:block' : 'block'}`}>
            <div className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-2">
              Plantel de Arqueros ({arqueros.length})
            </div>
            
            {cargandoLista ? (
              <div className="text-neutral-500 text-xs text-center py-8">Cargando lista...</div>
            ) : arqueros.length === 0 ? (
              <div className="text-neutral-500 text-xs text-center py-8">No hay alumnos registrados.</div>
            ) : (
              arqueros.map((arq) => (
                <button
                  type="button" key={arq.id} onClick={() => cargarHistorialArquero(arq)}
                  className={`w-full text-left p-3.5 sm:p-4 rounded-lg border text-xs transition-all flex flex-col gap-1 cursor-pointer active:scale-[0.99] ${
                    seleccionado?.id === arq.id 
                      ? 'bg-emerald-950/40 border-emerald-500/60 text-white' 
                      : 'bg-neutral-900 border-neutral-800/80 hover:border-neutral-700 text-neutral-300'
                  }`}
                >
                  <span className="font-bold text-sm text-neutral-100">{arq.nombre_completo}</span>
                  <div className="flex justify-between items-center gap-2 text-[11px] text-neutral-400 mt-1">
                    <span className="truncate">{arq.club}</span>
                    <span className="bg-neutral-800 px-2 py-0.5 rounded text-neutral-300 shrink-0">
                      {arq.categoria} {arq.division}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* COLUMNA DERECHA: EXTRACCIÓN DE EJERCICIOS */}
          <div className={`lg:col-span-2 bg-neutral-950 p-4 sm:p-6 rounded-xl border border-neutral-800 h-auto lg:h-[600px] overflow-y-auto ${!seleccionado ? 'hidden lg:block' : 'block'}`}>
            {!seleccionado ? (
              <div className="h-full flex flex-col justify-center items-center text-center text-neutral-500 py-12">
                <span className="text-3xl mb-2">🛡️</span>
                <p className="text-xs max-w-xs">
                  Seleccioná un alumno de la lista para extraer la lista completa de ejercicios y minutos acumulados en el año.
                </p>
              </div>
            ) : cargandoHistorial ? (
              <div className="h-full flex justify-center items-center text-neutral-500 text-xs py-12">
                Cruzando datos con Supabase...
              </div>
            ) : (
              <div className="space-y-5 sm:space-y-6">
                
                {/* Botón rápido para volver al plantel en celulares */}
                <div className="lg:hidden border-b border-neutral-800/80 pb-3">
                  <button
                    type="button"
                    onClick={() => setSeleccionado(null)}
                    className="inline-flex items-center text-xs font-semibold text-emerald-400 bg-emerald-950/40 border border-emerald-800/60 px-3 py-1.5 rounded-lg active:scale-95 transition-all"
                  >
                    ← Volver al plantel
                  </button>
                </div>

                {/* Cabecera del Alumno */}
                <div className="border-b border-neutral-800 pb-4">
                  <h2 className="text-lg sm:text-xl font-bold text-emerald-400">{seleccionado.nombre_completo}</h2>
                  <p className="text-xs text-neutral-400 mt-1">
                    Ficha Activa — <span className="text-neutral-200">{seleccionado.club}</span> ({seleccionado.categoria} - Fila {seleccionado.division})
                  </p>
                </div>

                {/* Listado acumulado de ejercicios ejecutados */}
                <div className="space-y-3">
                  <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider mb-1">
                    📋 Ejercicios Ejecutados ({ejerciciosRealizados.length})
                  </div>
                  
                  {ejerciciosRealizados.length === 0 ? (
                    <div className="text-neutral-500 text-xs py-8 text-center bg-neutral-900 rounded-lg border border-neutral-800/40">
                      Este arquero no registra entrenamientos asistidos o no se le han asignado ejercicios en sus días de asistencia.
                    </div>
                  ) : (
                    ejerciciosRealizados.map((item, idx) => (
                      <div key={idx} className="bg-neutral-900 border border-neutral-800 p-3.5 sm:p-4 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 text-xs">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="bg-neutral-800 text-neutral-400 font-mono font-bold px-1.5 py-0.5 rounded text-[10px]">
                              [{item.ejercicios?.codigo}]
                            </span>
                            <span className="font-semibold text-neutral-200 text-sm">{item.ejercicios?.nombre}</span>
                          </div>
                          <p className="text-[11px] text-neutral-400">
                            Área: {item.ejercicios?.rubro} — Sesión Nº {item.entrenamientos?.numero_entrenamiento}
                          </p>
                        </div>
                        
                        <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-t-0 border-neutral-800/60 pt-2 sm:pt-0 shrink-0">
                          <span className="text-[11px] text-neutral-500 font-medium font-mono">
                            {item.entrenamientos?.fecha ? new Date(item.entrenamientos.fecha).toLocaleDateString() : 'Sin fecha'}
                          </span>
                          <span className="text-emerald-400 font-bold bg-emerald-950/40 border border-emerald-800/40 px-3 py-1 rounded text-xs font-mono">
                            {item.duracion_minutos} Min
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}

