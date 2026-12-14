'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link'; 
import { supabase } from '@/supabaseClient';

export default function CargarEjercicio() {
  const [formData, setFormData] = useState({
    codigo: '',
    nombre: '',
    desarrollo: '',
    objetivo: '', // ← Campo unificado de objetivos/subrubro a la nueva etiqueta técnica
    cantidad_jugadores: '',
    rubro: '',      
    club_asociado: '',
    multimedia_url: ''
  });

  // Catálogos cargados dinámicamente desde Supabase
  const [rubrosDB, setRubrosDB] = useState<any[]>([]);
  const [subrubrosDB, setSubrubrosDB] = useState<any[]>([]);
  const [objetivosFiltrados, setObjetivosFiltrados] = useState<any[]>([]);
  
  // Buscador rápido dentro de los objetivos del rubro seleccionado
  const [busquedaObjetivo, setBusquedaObjetivo] = useState('');
  const [generandoCodigo, setGenerandoCodigo] = useState(false);

  // ID del usuario logueado para cumplir con la integridad de la base de datos
  const [userId, setUserId] = useState<string | null>(null);

  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  // Función auxiliar: genera el código PREFIJO + 4 dígitos verificando que no exista
  const generarSiguienteCodigoUnico = async (nombreRubro: string): Promise<string> => {
    if (!nombreRubro || nombreRubro.trim() === '') return '';

    const prefijo = nombreRubro
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z]/g, '')
      .substring(0, 3)
      .toUpperCase()
      .padEnd(3, 'X');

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
          const num = parseInt(limpio.slice(3), 10);
          if (!isNaN(num) && num > maxNumero) {
            maxNumero = num;
          }
        }
      });
    }

    // Toma el mayor entre el número más alto encontrado y la cantidad existente + 1
    let siguiente = Math.max(maxNumero, codigosUsados.size) + 1;
    let candidato = `${prefijo}${String(siguiente).padStart(4, '0')}`;

    // Garantiza que nunca devuelva un código ya existente
    while (codigosUsados.has(candidato)) {
      siguiente++;
      candidato = `${prefijo}${String(siguiente).padStart(4, '0')}`;
    }

    return candidato;
  };

  // 1. CARGAR LOS RUBROS, OBJETIVOS Y USUARIO ACTUAL DESDE SUPABASE
  useEffect(() => {
    const descargarDatosIniciales = async () => {
      const { data: rubros } = await supabase.from('rubros').select('*');
      const { data: subrubros } = await supabase.from('subrubros').select('*');

      if (rubros) setRubrosDB(rubros);
      if (subrubros) setSubrubrosDB(subrubros);

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
      }
    };

    descargarDatosIniciales();
  }, []);

  // 2. EFECTO REACTIVO: Filtra objetivos y genera el código automático según el Tipo (Rubro)
  useEffect(() => {
    let cancelado = false;

    const actualizarPorRubro = async () => {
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
      } else {
        setObjetivosFiltrados([]);
      }

      setGenerandoCodigo(true);
      const nuevoCodigo = await generarSiguienteCodigoUnico(formData.rubro);
      if (!cancelado) {
        setFormData(prev => ({ ...prev, objetivo: '', codigo: nuevoCodigo }));
        setGenerandoCodigo(false);
      }
    };

    actualizarPorRubro();

    return () => {
      cancelado = true;
    };
  }, [formData.rubro, rubrosDB, subrubrosDB]);

  // Lista final de objetivos aplicando el buscador de texto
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    // Bloqueamos cualquier intento de edición manual sobre 'codigo'
    if (e.target.name === 'codigo') return;
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      // Verificación final antes de guardar: confirmamos que el código siga libre
      let codigoFinal = formData.codigo.trim();
      if (!codigoFinal && formData.rubro) {
        codigoFinal = await generarSiguienteCodigoUnico(formData.rubro);
      } else if (codigoFinal) {
        const { data: yaExiste } = await supabase
          .from('ejercicios')
          .select('id')
          .eq('codigo', codigoFinal)
          .maybeSingle();

        if (yaExiste) {
          codigoFinal = await generarSiguienteCodigoUnico(formData.rubro);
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

    } catch (error: any) {
      console.error(error);
      setMensaje({ tipo: 'error', texto: `Error: ${error.message || 'Verifique los campos.'}` });
    } finally {
      setCargando(false);
    }
  };
  return (
    <div className="min-h-screen bg-neutral-950 text-white p-6 md:p-12 font-sans">
      <div className="max-w-3xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-8 shadow-2xl">
        
        {/* Encabezado */}
        <div className="border-b border-neutral-800 pb-6 mb-6 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-emerald-400">TRAINING KEEPER APP</h1>
            <p className="text-neutral-400 text-sm mt-1">Catálogo de Ejercicios — Clasificación Inteligente por Objetivos</p>
          </div>
          <Link href="/" className="text-xs text-neutral-400 hover:text-emerald-400 border border-neutral-800 px-3 py-1.5 rounded-lg transition-colors bg-neutral-950">
            ← Volver al Menú
          </Link>
        </div>

        {/* Alertas de estado */}
        {mensaje.texto && (
          <div className={`p-4 mb-6 rounded-lg text-sm font-semibold border ${
            mensaje.tipo === 'exito' ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60' : 'bg-red-950/40 text-red-400 border-red-800/60'
          }`}>
            {mensaje.texto}
          </div>
        )}

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="space-y-6">
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
                placeholder={generandoCodigo ? 'Generando...' : 'Automático según Tipo'}
                value={generandoCodigo ? 'Generando...' : formData.codigo}
                className="w-full bg-neutral-950/70 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm font-mono font-bold text-emerald-400 cursor-not-allowed select-none focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Nombre del Ejercicio</label>
              <input type="text" name="nombre" required placeholder="Ej: Reacción ante desvíos y control de rebote" value={formData.nombre} onChange={handleChange} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500" />
            </div>
          </div>

          {/* CLASIFICACIÓN DINÁMICA CONECTADA A RUBROS Y OBJETIVOS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Clasificación (Tipo)</label>
              <select 
                name="rubro" 
                required 
                value={formData.rubro} 
                onChange={handleChange} 
                className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 text-neutral-300"
              >
                <option value="">Seleccionar Tipo...</option>
                {rubrosDB.map(r => (
                  <option key={r.id} value={r.nombre}>{r.nombre}</option>
                ))}
              </select>
            </div>
            
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Objetivo Principal</label>
              {formData.rubro && objetivosFiltrados.length > 0 && (
                <input
                  type="text"
                  value={busquedaObjetivo}
                  onChange={(e) => setBusquedaObjetivo(e.target.value)}
                  placeholder="🔍 Buscar objetivo..."
                  className="w-full mb-2 bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-emerald-500"
                />
              )}
              <select 
                name="objetivo" 
                required 
                value={formData.objetivo} 
                onChange={handleChange} 
                disabled={!formData.rubro}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 text-neutral-300 disabled:bg-neutral-950 disabled:text-neutral-600"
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
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Arqueros Necesarios</label>
              <input type="text" name="cantidad_jugadores" placeholder="Ej: 1 Keeper / 2 Porteros" value={formData.cantidad_jugadores} onChange={handleChange} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Club Asociado (Opcional)</label>
            <input type="text" name="club_asociado" placeholder="Ej: Club San Fernando" value={formData.club_asociado} onChange={handleChange} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500" />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Link del Video o Imagen Esquema</label>
            <input type="url" name="multimedia_url" placeholder="Ej: https://youtube.com..." value={formData.multimedia_url} onChange={handleChange} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 text-emerald-400" />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">Desarrollo Paso a Paso</label>
            <textarea name="desarrollo" required rows={5} placeholder="Secuencia detallada del entrenamiento..." value={formData.desarrollo} onChange={handleChange} className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 resize-none leading-relaxed" />
          </div>

          {/* Botón Guardar */}
          <div className="flex justify-end pt-4">
            <button 
              type="submit" 
              disabled={cargando || generandoCodigo}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold text-sm uppercase tracking-wide px-8 py-3 rounded-lg shadow-md transition-all transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {cargando ? 'Guardando...' : 'Guardar Ejercicio'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
