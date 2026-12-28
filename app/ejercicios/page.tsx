'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { supabase } from '@/supabaseClient';

export default function CargarEjercicio() {
  const [vistaActiva, setVistaActiva] = useState<'cargar' | 'reporte'>('cargar');

  const [formData, setFormData] = useState({
    codigo: '',
    nombre: '',
    desarrollo: '',
    objetivo: '',
    cantidad_jugadores: '',
    rubro: '',
    club_asociado: '',
    multimedia_url: ''
  });

  const [rubrosDB, setRubrosDB] = useState<any[]>([]);
  const [subrubrosDB, setSubrubrosDB] = useState<any[]>([]);
  const [ejerciciosDB, setEjerciciosDB] = useState<any[]>([]);
  const [objetivosFiltrados, setObjetivosFiltrados] = useState<any[]>([]);

  const [busquedaObjetivo, setBusquedaObjetivo] = useState('');
  const [generandoCodigo, setGenerandoCodigo] = useState(false);
  const [analizandoIA, setAnalizandoIA] = useState(false);

  const [filtroRubro, setFiltroRubro] = useState('');
  const [filtroObjetivo, setFiltroObjetivo] = useState('');
  const [filtroVideo, setFiltroVideo] = useState<'todos' | 'con_video' | 'sin_video'>('todos');
  const [filtroTexto, setFiltroTexto] = useState('');

  const [userId, setUserId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  const generarSiguienteCodigoUnico = async (
    nombreRubro: string,
    nombreObjetivo: string
  ): Promise<string> => {
    if (!nombreRubro || !nombreObjetivo) return '';

    const limpiar = (txt: string, largo: number) =>
      txt
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .substring(0, largo)
        .toUpperCase()
        .padEnd(largo, 'X');

    const prefijo = `${limpiar(nombreRubro, 3)}${limpiar(nombreObjetivo, 2)}`;

    const { data: existentes, error } = await supabase
      .from('ejercicios')
      .select('codigo')
      .ilike('codigo', `${prefijo}%`);

    if (error) {
      console.error('Error consultando códigos existentes:', error);
      return `${prefijo}0001`;
    }

    const codigosUsados = new Set<string>();
    let maxNumero = 0;

    if (existentes && existentes.length > 0) {
      existentes.forEach((item: { codigo: string | null }) => {
        if (!item.codigo) return;
        const limpio = item.codigo.trim().toUpperCase();
        codigosUsados.add(limpio);

        if (limpio.startsWith(prefijo)) {
          const num = parseInt(limpio.slice(5), 10);
          if (!isNaN(num) && num > maxNumero) {
            maxNumero = num;
          }
        }
      });
    }

    let siguiente = maxNumero + 1;
    let candidato = `${prefijo}${String(siguiente).padStart(4, '0')}`;

    while (codigosUsados.has(candidato)) {
      siguiente++;
      candidato = `${prefijo}${String(siguiente).padStart(4, '0')}`;
    }

    return candidato;
  };

  const cargarEjercicios = async () => {
    const { data: ejercicios } = await supabase
      .from('ejercicios')
      .select('*')
      .order('codigo', { ascending: false });

    if (ejercicios) setEjerciciosDB(ejercicios);
  };

  useEffect(() => {
    const descargarDatosIniciales = async () => {
      const [{ data: rubros }, { data: subrubros }] = await Promise.all([
        supabase.from('rubros').select('*'),
        supabase.from('subrubros').select('*'),
      ]);

      if (rubros) setRubrosDB(rubros);
      if (subrubros) setSubrubrosDB(subrubros);

      await cargarEjercicios();

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
      }
    };

    descargarDatosIniciales();
  }, []);
  useEffect(() => {
    setBusquedaObjetivo('');

    if (!formData.rubro) {
      setObjetivosFiltrados([]);
      setFormData(prev => ({ ...prev, objetivo: '', codigo: '' }));
      return;
    }

    const rubroActual = rubrosDB.find(r => r.nombre === formData.rubro);
    if (rubroActual) {
      const filtrados = subrubrosDB.filter(s => s.rubro_id === rubroActual.id);
      setObjetivosFiltrados(filtrados);

      const objetivoEsValido = filtrados.some(s => s.nombre === formData.objetivo);
      if (formData.objetivo && !objetivoEsValido) {
        setFormData(prev => ({ ...prev, objetivo: '', codigo: '' }));
      }
    } else {
      setObjetivosFiltrados([]);
    }
  }, [formData.rubro, rubrosDB, subrubrosDB]);

  useEffect(() => {
    let cancelado = false;

    const actualizarCodigo = async () => {
      if (!formData.rubro || !formData.objetivo) {
        setFormData(prev => (prev.codigo ? { ...prev, codigo: '' } : prev));
        return;
      }

      setGenerandoCodigo(true);
      const nuevoCodigo = await generarSiguienteCodigoUnico(formData.rubro, formData.objetivo);
      if (!cancelado) {
        setFormData(prev => ({ ...prev, codigo: nuevoCodigo }));
        setGenerandoCodigo(false);
      }
    };

    actualizarCodigo();

    return () => {
      cancelado = true;
    };
  }, [formData.rubro, formData.objetivo]);

  const objetivosVisibles = useMemo(() => {
    if (!busquedaObjetivo.trim()) return objetivosFiltrados;
    const termino = busquedaObjetivo
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return objetivosFiltrados.filter(o =>
      (o.nombre || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .includes(termino)
    );
  }, [objetivosFiltrados, busquedaObjetivo]);

  const objetivosParaFiltro = useMemo(() => {
    if (!filtroRubro) {
      const unicos = Array.from(new Set(subrubrosDB.map(s => s.nombre).filter(Boolean))).sort();
      return unicos as string[];
    }
    const rubroObj = rubrosDB.find(r => r.nombre === filtroRubro);
    if (!rubroObj) return [];
    const filtrados = subrubrosDB
      .filter(s => s.rubro_id === rubroObj.id)
      .map(s => s.nombre)
      .filter(Boolean);
    return Array.from(new Set(filtrados)).sort() as string[];
  }, [filtroRubro, rubrosDB, subrubrosDB]);

  const ejerciciosFiltrados = useMemo(() => {
    return ejerciciosDB.filter(ej => {
      if (filtroRubro && ej.rubro !== filtroRubro) return false;

      const objEjercicio = ej.objetivos || ej.subrubro || '';
      if (filtroObjetivo && objEjercicio !== filtroObjetivo) return false;

      const tieneVideo = Boolean(ej.multimedia_url && ej.multimedia_url.trim() !== '');
      if (filtroVideo === 'con_video' && !tieneVideo) return false;
      if (filtroVideo === 'sin_video' && tieneVideo) return false;

      if (filtroTexto.trim() !== '') {
        const q = filtroTexto.toLowerCase();
        const coincideCodigo = (ej.codigo || '').toLowerCase().includes(q);
        const coincideNombre = (ej.nombre || '').toLowerCase().includes(q);
        if (!coincideCodigo && !coincideNombre) return false;
      }

      return true;
    });
  }, [ejerciciosDB, filtroRubro, filtroObjetivo, filtroVideo, filtroTexto]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    if (e.target.name === 'codigo') return;
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleAnalizarInstagram = async () => {
    const url = formData.multimedia_url.trim();
    if (!url) {
      setMensaje({ tipo: 'error', texto: 'Primero pega el enlace del video de Instagram.' });
      return;
    }

    setAnalizandoIA(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      const res = await fetch('/api/analizar-instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          rubros: rubrosDB,
          subrubros: subrubrosDB,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'No se pudo analizar el video.');
      }

      const rubroValido = rubrosDB.find(
        r => r.nombre.toLowerCase() === (data.rubro || '').toLowerCase()
      );
      const objetivoValido = rubroValido
        ? subrubrosDB.find(
            s =>
              s.rubro_id === rubroValido.id &&
              s.nombre.toLowerCase() === (data.objetivo || '').toLowerCase()
          )
        : null;

      setFormData(prev => ({
        ...prev,
        nombre: data.nombre || prev.nombre,
        rubro: rubroValido ? rubroValido.nombre : prev.rubro,
        objetivo: objetivoValido ? objetivoValido.nombre : prev.objetivo,
        cantidad_jugadores: data.cantidad_jugadores || prev.cantidad_jugadores,
        desarrollo: data.desarrollo || prev.desarrollo,
      }));

      setMensaje({
        tipo: 'exito',
        texto: '✨ Video analizado con IA. Revisa los campos autocompletados antes de guardar.',
      });
    } catch (error: any) {
      console.error(error);
      setMensaje({
        tipo: 'error',
        texto: `Error al analizar con IA: ${error.message}`,
      });
    } finally {
      setAnalizandoIA(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      let codigoFinal = formData.codigo.trim();
      if (!codigoFinal && formData.rubro && formData.objetivo) {
        codigoFinal = await generarSiguienteCodigoUnico(formData.rubro, formData.objetivo);
      } else if (codigoFinal) {
        const { data: yaExiste } = await supabase
          .from('ejercicios')
          .select('id')
          .eq('codigo', codigoFinal)
          .maybeSingle();

        if (yaExiste) {
          codigoFinal = await generarSiguienteCodigoUnico(formData.rubro, formData.objetivo);
        }
      }

      const { error } = await supabase
        .from('ejercicios')
        .insert([
          {
            codigo: codigoFinal,
            nombre: formData.nombre.trim(),
            desarrollo: formData.desarrollo.trim(),
            cantidad_jugadores: formData.cantidad_jugadores.trim(),
            rubro: formData.rubro,
            club_asociado: formData.club_asociado.trim(),
            multimedia_url: formData.multimedia_url.trim(),
            subrubro: formData.objetivo,
            objetivos: formData.objetivo,
            user_id: userId
          }
        ]);

      if (error) throw error;

      setMensaje({
        tipo: 'exito',
        texto: `¡Ejercicio táctico guardado exitosamente con el código ${codigoFinal}! 🚀`
      });
      setFormData({
        codigo: '', nombre: '', desarrollo: '', objetivo: '',
        cantidad_jugadores: '', rubro: '', club_asociado: '', multimedia_url: ''
      });
      setBusquedaObjetivo('');

      await cargarEjercicios();

    } catch (error: any) {
      console.error(error);
      setMensaje({ tipo: 'error', texto: `Error: ${error.message || 'Verifique los campos.'}` });
    } finally {
      setCargando(false);
    }
  };

  const imprimirReportePDF = () => {
    window.print();
  };
  return (
    <div className="min-h-screen bg-neutral-950 text-white p-3 sm:p-6 md:p-12 pb-20 sm:pb-12 font-sans print:bg-white print:text-black print:p-0">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 14mm;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      <div className="max-w-5xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-4 sm:p-8 shadow-2xl print:max-w-none print:bg-white print:border-none print:shadow-none print:p-0">
        
        <div className="border-b border-neutral-800 pb-5 sm:pb-6 mb-5 sm:mb-6 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4 print:hidden">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-400">
              TRAINING KEEPER APP
            </h1>
            <p className="text-neutral-400 text-xs sm:text-sm mt-1">
              Catálogo de Ejercicios — Clasificación Inteligente y Reportes
            </p>
          </div>
          <Link 
            href="/" 
            className="w-full sm:w-auto text-center text-xs font-medium text-neutral-400 hover:text-emerald-400 border border-neutral-800 px-3.5 py-2 sm:py-1.5 rounded-lg transition-colors bg-neutral-950 active:scale-95"
          >
            ← Volver al Menú
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:flex gap-2 mb-6 border-b border-neutral-800 pb-4 print:hidden">
          <button
            type="button"
            onClick={() => setVistaActiva('cargar')}
            className={`px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors text-center active:scale-95 ${
              vistaActiva === 'cargar'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            + Cargar Nuevo
          </button>

          <button
            type="button"
            onClick={() => setVistaActiva('reporte')}
            className={`px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 sm:gap-2 active:scale-95 ${
              vistaActiva === 'reporte'
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
            }`}
          >
            <span>📄 Listado y PDF</span>
            <span className="text-[11px] sm:text-xs bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-full">
              {ejerciciosDB.length}
            </span>
          </button>
        </div>

        {vistaActiva === 'cargar' && (
          <div className="max-w-3xl mx-auto">
            {mensaje.texto && (
              <div className={`p-3.5 sm:p-4 mb-5 sm:mb-6 rounded-lg text-xs sm:text-sm font-semibold border ${
                mensaje.tipo === 'exito' ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60' : 'bg-red-950/40 text-red-400 border-red-800/60'
              }`}>
                {mensaje.texto}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                  Link del Video (Instagram / YouTube) o Esquema
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input 
                    type="url" 
                    name="multimedia_url" 
                    placeholder="Ej: https://instagram.com..." 
                    value={formData.multimedia_url} 
                    onChange={handleChange} 
                    className="flex-1 bg-neutral-900 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500 text-emerald-400" 
                  />
                  {formData.multimedia_url.includes('instagram.com') && (
                    <button
                      type="button"
                      onClick={handleAnalizarInstagram}
                      disabled={analizandoIA}
                      className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-xs uppercase tracking-wider px-4 py-3 sm:py-2.5 rounded-lg shadow transition-all active:scale-95 whitespace-nowrap"
                    >
                      {analizandoIA ? '⏳ Analizando...' : '✨ Completar con IA'}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500 mt-1.5">
                  Si pegas un link de Instagram, presiona <strong className="text-neutral-300">Completar con IA</strong> para rellenar automáticamente los datos desde el video.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                    Código Único (Auto)
                  </label>
                  <input
                    type="text"
                    name="codigo"
                    required
                    readOnly
                    tabIndex={-1}
                    placeholder={generandoCodigo ? 'Generando...' : 'Elige Tipo y Objetivo'}
                    value={generandoCodigo ? 'Generando...' : formData.codigo}
                    className="w-full bg-neutral-950/70 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm font-mono font-bold text-emerald-400 cursor-not-allowed select-none focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                    Nombre del Ejercicio
                  </label>
                  <input 
                    type="text" name="nombre" required placeholder="Ej: Reacción ante desvíos y control de rebote" value={formData.nombre} onChange={handleChange} 
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500" 
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                    Clasificación (Tipo)
                  </label>
                  <select 
                    name="rubro" 
                    required 
                    value={formData.rubro} 
                    onChange={handleChange} 
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500 text-neutral-300"
                  >
                    <option value="">Seleccionar Tipo...</option>
                    {rubrosDB.map(r => (
                      <option key={r.id} value={r.nombre}>{r.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                    Objetivo Principal
                  </label>
                  {formData.rubro && objetivosFiltrados.length > 0 && (
                    <input
                      type="text"
                      value={busquedaObjetivo}
                      onChange={(e) => setBusquedaObjetivo(e.target.value)}
                      placeholder="🔍 Buscar objetivo..."
                      className="w-full mb-2 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 sm:py-1.5 text-base sm:text-xs text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-emerald-500"
                    />
                  )}
                  <select 
                    name="objetivo" 
                    required 
                    value={formData.objetivo} 
                    onChange={handleChange} 
                    disabled={!formData.rubro}
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500 text-neutral-300 disabled:bg-neutral-950 disabled:text-neutral-600"
                  >
                    <option value="">
                      {!formData.rubro
                        ? 'Primero elija un Tipo'
                        : objetivosVisibles.length === 0
                          ? 'Sin coincidencias...'
                          : 'Seleccionar Objetivo...'}
                    </option>
                    {objetivosVisibles.map(o => (
                      <option key={o.id} value={o.nombre}>{o.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                    Arqueros Necesarios
                  </label>
                  <input 
                    type="text" name="cantidad_jugadores" placeholder="Ej: 1 Keeper / 2 Porteros" value={formData.cantidad_jugadores} onChange={handleChange} 
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                  Club Asociado (Opcional)
                </label>
                <input 
                  type="text" name="club_asociado" placeholder="Ej: Club San Fernando" value={formData.club_asociado} onChange={handleChange} 
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500" 
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                  Desarrollo Paso a Paso
                </label>
                <textarea 
                  name="desarrollo" required rows={5} placeholder="Secuencia detallada del entrenamiento..." value={formData.desarrollo} onChange={handleChange} 
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-3 sm:py-2.5 text-base sm:text-sm focus:outline-none focus:border-emerald-500 resize-none leading-relaxed" 
                />
              </div>

              <div className="flex justify-end pt-3 sm:pt-4">
                <button 
                  type="submit" 
                  disabled={cargando || generandoCodigo || analizandoIA}
                  className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm uppercase tracking-wide px-8 py-3.5 sm:py-3 rounded-lg shadow-md transition-all active:scale-[0.98]"
                >
                  {cargando ? 'Guardando...' : 'Guardar Ejercicio'}
                </button>
              </div>
            </form>
          </div>
        )}
        {vistaActiva === 'reporte' && (
          <div>
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 sm:p-5 mb-5 sm:mb-6 space-y-4 print:hidden">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Clasificación (Tipo)
                  </label>
                  <select
                    value={filtroRubro}
                    onChange={(e) => {
                      setFiltroRubro(e.target.value);
                      setFiltroObjetivo('');
                    }}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2.5 sm:py-2 text-base sm:text-sm text-neutral-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Todas las clasificaciones</option>
                    {rubrosDB.map(r => (
                      <option key={r.id} value={r.nombre}>{r.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Objetivo
                  </label>
                  <select
                    value={filtroObjetivo}
                    onChange={(e) => setFiltroObjetivo(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2.5 sm:py-2 text-base sm:text-sm text-neutral-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Todos los objetivos</option>
                    {objetivosParaFiltro.map(obj => (
                      <option key={obj} value={obj}>{obj}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Buscar por Código o Nombre
                  </label>
                  <input
                    type="text"
                    value={filtroTexto}
                    onChange={(e) => setFiltroTexto(e.target.value)}
                    placeholder="Ej: TEJU001 o rebote..."
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2.5 sm:py-2 text-base sm:text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-3 border-t border-neutral-800/80">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase text-neutral-400 mr-1">Video:</span>
                  <button
                    type="button"
                    onClick={() => setFiltroVideo('todos')}
                    className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border transition-colors active:scale-95 ${
                      filtroVideo === 'todos'
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-400'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroVideo('con_video')}
                    className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border transition-colors active:scale-95 ${
                      filtroVideo === 'con_video'
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-400'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    🎥 Con Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroVideo('sin_video')}
                    className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold border transition-colors active:scale-95 ${
                      filtroVideo === 'sin_video'
                        ? 'bg-amber-600/20 border-amber-500 text-amber-400'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    🚫 Sin Video
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                  <span className="text-xs text-neutral-400 text-center sm:text-left">
                    Mostrando <strong className="text-white">{ejerciciosFiltrados.length}</strong> ejercicios
                  </span>
                  <button
                    type="button"
                    onClick={imprimirReportePDF}
                    disabled={ejerciciosFiltrados.length === 0}
                    className="w-full sm:w-auto justify-center bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-xs uppercase tracking-wider px-5 py-3 sm:py-2.5 rounded-lg shadow transition-colors flex items-center gap-2 active:scale-95"
                  >
                    <span>🖨️ Generar Reporte PDF</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="hidden print:block border-b-2 border-black pb-3 mb-4">
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-xl font-bold uppercase tracking-tight">TRAINING KEEPER APP — Reporte de Ejercicios</h2>
                  <p className="text-xs text-neutral-600 mt-1">
                    Clasificación: <strong>{filtroRubro || 'Todas'}</strong> | Objetivo: <strong>{filtroObjetivo || 'Todos'}</strong> | Filtro Video:{' '}
                    <strong>
                      {filtroVideo === 'todos' ? 'Todos' : filtroVideo === 'con_video' ? 'Con Video' : 'Sin Video'}
                    </strong>
                  </p>
                </div>
                <div className="text-right text-xs text-neutral-600">
                  <p>Fecha: {new Date().toLocaleDateString('es-AR')}</p>
                  <p>Total: <strong>{ejerciciosFiltrados.length}</strong> ejercicios</p>
                </div>
              </div>
            </div>
            {ejerciciosFiltrados.length === 0 ? (
              <div className="text-center py-10 sm:py-12 bg-neutral-950/50 border border-neutral-800 rounded-xl text-neutral-400 text-sm">
                No se encontraron ejercicios con los filtros seleccionados.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3.5 md:hidden print:hidden">
                  {ejerciciosFiltrados.map((ej) => {
                    const tieneVideo = Boolean(ej.multimedia_url && ej.multimedia_url.trim() !== '');
                    return (
                      <div 
                        key={ej.id || ej.codigo} 
                        className="bg-neutral-950 border border-neutral-800/90 p-4 rounded-xl shadow-md flex flex-col gap-2.5"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-800/50 px-2 py-0.5 rounded">
                            {ej.codigo}
                          </span>
                          <span className="text-[11px] font-medium text-neutral-400 bg-neutral-900 border border-neutral-800 px-2 py-0.5 rounded">
                            {ej.rubro || 'Sin tipo'}
                          </span>
                        </div>

                        <h3 className="font-bold text-white text-base leading-snug">
                          {ej.nombre}
                        </h3>

                        <p className="text-xs text-neutral-400">
                          Objetivo: <span className="text-neutral-200 font-medium">{ej.objetivos || ej.subrubro || '-'}</span>
                        </p>

                        {ej.desarrollo && (
                          <p className="text-xs text-neutral-400 line-clamp-3 bg-neutral-900/70 p-2.5 rounded-lg border border-neutral-800/60 leading-relaxed">
                            {ej.desarrollo}
                          </p>
                        )}

                        <div className="pt-1 flex justify-end">
                          {tieneVideo ? (
                            <a
                              href={ej.multimedia_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full text-center px-3 py-2 rounded-lg text-xs font-bold bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 hover:bg-emerald-900/60 active:scale-95 transition-all"
                            >
                              🎥 Ver Video ↗
                            </a>
                          ) : (
                            <span className="w-full text-center px-3 py-2 rounded-lg text-xs font-semibold bg-amber-950/30 text-amber-400/90 border border-amber-800/40">
                              Sin video adjunto
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block print:block overflow-x-auto border border-neutral-800 rounded-xl print:border-neutral-300 print:rounded-none">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-neutral-950 border-b border-neutral-800 text-xs uppercase tracking-wider text-neutral-400 print:bg-neutral-100 print:text-black print:border-neutral-400">
                        <th className="py-3 px-4">Código</th>
                        <th className="py-3 px-4">Ejercicio / Desarrollo</th>
                        <th className="py-3 px-4">Clasificación</th>
                        <th className="py-3 px-4">Objetivo</th>
                        <th className="py-3 px-4 text-center">Video</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800 print:divide-neutral-300">
                      {ejerciciosFiltrados.map((ej) => {
                        const tieneVideo = Boolean(ej.multimedia_url && ej.multimedia_url.trim() !== '');
                        return (
                          <tr key={ej.id || ej.codigo} className="hover:bg-neutral-950/60 print:break-inside-avoid">
                            <td className="py-3 px-4 font-mono font-bold text-emerald-400 whitespace-nowrap align-top print:text-black">
                              {ej.codigo}
                            </td>
                            <td className="py-3 px-4 align-top">
                              <div className="font-semibold text-white print:text-black">{ej.nombre}</div>
                              {ej.desarrollo && (
                                <p className="text-xs text-neutral-400 mt-1 line-clamp-2 print:line-clamp-none print:text-neutral-700">
                                  {ej.desarrollo}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-neutral-300 align-top whitespace-nowrap print:text-black">
                              {ej.rubro || '-'}
                            </td>
                            <td className="py-3 px-4 text-neutral-300 align-top print:text-black">
                              {ej.objetivos || ej.subrubro || '-'}
                            </td>
                            <td className="py-3 px-4 text-center align-top whitespace-nowrap">
                              {tieneVideo ? (
                                <a
                                  href={ej.multimedia_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-block px-2.5 py-1 rounded text-xs font-semibold bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 hover:bg-emerald-900/60 print:border-none print:bg-transparent print:text-black print:p-0"
                                >
                                  <span className="print:hidden">Ver Video ↗</span>
                                  <span className="hidden print:inline">Sí (Con video)</span>
                                </a>
                              ) : (
                                <span className="inline-block px-2.5 py-1 rounded text-xs font-semibold bg-amber-950/40 text-amber-400 border border-amber-800/50 print:border-none print:bg-transparent print:text-neutral-500 print:p-0">
                                  Sin video
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  );
}


