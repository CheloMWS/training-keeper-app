'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@supabase/ssr';

const DIAS_SEMANA = [
  { valor: 1, nombre: 'Lunes' },
  { valor: 2, nombre: 'Martes' },
  { valor: 3, nombre: 'Miércoles' },
  { valor: 4, nombre: 'Jueves' },
  { valor: 5, nombre: 'Viernes' },
  { valor: 6, nombre: 'Sábado' },
  { valor: 0, nombre: 'Domingo' },
];

const MESES = [
  { valor: 1, nombre: 'Enero' },
  { valor: 2, nombre: 'Febrero' },
  { valor: 3, nombre: 'Marzo' },
  { valor: 4, nombre: 'Abril' },
  { valor: 5, nombre: 'Mayo' },
  { valor: 6, nombre: 'Junio' },
  { valor: 7, nombre: 'Julio' },
  { valor: 8, nombre: 'Agosto' },
  { valor: 9, nombre: 'Septiembre' },
  { valor: 10, nombre: 'Octubre' },
  { valor: 11, nombre: 'Noviembre' },
  { valor: 12, nombre: 'Diciembre' },
];

export default function PlanificacionAnualPage() {
  const anioActual = new Date().getFullYear();

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [clubes, setClubes] = useState<string[]>([]);
  const [equiposRaw, setEquiposRaw] = useState<any[]>([]);
  const [objetivosCatalogo, setObjetivosCatalogo] = useState<string[]>([]);
  const [alumnosEquipo, setAlumnosEquipo] = useState<any[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const [clubSel, setClubSel] = useState('');
  const [categoriaSel, setCategoriaSel] = useState('');
  const [anioSel, setAnioSel] = useState<number>(anioActual);
  const [mesSel, setMesSel] = useState<number>(new Date().getMonth() + 1);
  const [semanaSel, setSemanaSel] = useState<number>(0);

  const [horarios, setHorarios] = useState<any[]>([]);
  const [planObjetivos, setPlanObjetivos] = useState<any[]>([]);
  const [ajustesIndividuales, setAjustesIndividuales] = useState<any[]>([]);

  const [nuevoDia, setNuevoDia] = useState<number>(2);
  const [horaInicio, setHoraInicio] = useState('18:00');
  const [horaFin, setHoraFin] = useState('19:30');

  const [nuevoObjetivo, setNuevoObjetivo] = useState('');
  const [minutosObjetivo, setMinutosObjetivo] = useState<number>(60);
  const [notasObjetivo, setNotasObjetivo] = useState('');

  const [planEditandoIndividual, setPlanEditandoIndividual] = useState<any | null>(null);
  const [alumnoIndSel, setAlumnoIndSel] = useState('');
  const [objetivoInd, setObjetivoInd] = useState('');
  const [minutosInd, setMinutosInd] = useState<number>(60);
  const [motivoInd, setMotivoInd] = useState('');

  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  useEffect(() => {
    async function cargarBase() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setUserId(user.id);

      const [
        { data: clubesData },
        { data: categoriasData },
        { data: alumnosCatsData },
        { data: subrubrosData },
      ] = await Promise.all([
        supabase.from('clubes').select('*'),
        supabase.from('categorias').select('*'),
        supabase.from('alumnos').select('club, categoria'),
        supabase.from('subrubros').select('nombre'),
      ]);

      if (clubesData) {
        const nombresClubes = clubesData
          .map((c: any) => c.nombre || c.club || c.descripcion || c.titulo)
          .filter(Boolean) as string[];
        setClubes(Array.from(new Set(nombresClubes)).sort() as string[]);
      }

      if (categoriasData && categoriasData.length > 0) {
        setEquiposRaw(categoriasData);
      } else if (alumnosCatsData && alumnosCatsData.length > 0) {
        setEquiposRaw(alumnosCatsData);
      }

      if (subrubrosData) {
        const objs = subrubrosData.map((s: any) => s.nombre).filter(Boolean) as string[];
        setObjetivosCatalogo(Array.from(new Set(objs)).sort() as string[]);
      }
    }
    cargarBase();
  }, [supabase]);


  const categoriasDisponibles = useMemo(() => {
    if (!clubSel) return [];
    const filtrados = equiposRaw.filter((eq: any) => {
      if (!eq.club && !eq.club_nombre) return true;
      return (eq.club || eq.club_nombre) === clubSel;
    });
    const lista = filtrados.length > 0 ? filtrados : equiposRaw;
    const nombres = lista
      .map((eq: any) => eq.categoria || eq.nombre || eq.equipo)
      .filter(Boolean) as string[];
    return Array.from(new Set(nombres)).sort() as string[];
  }, [clubSel, equiposRaw]);
  const recargarDatosPlanificacion = async () => {
    if (!clubSel || !categoriaSel) {
      setHorarios([]);
      setPlanObjetivos([]);
      setAjustesIndividuales([]);
      setAlumnosEquipo([]);
      return;
    }

    setCargando(true);
    try {
      const [
        { data: horariosData },
        { data: planData },
        { data: indData },
        { data: alumnosData },
      ] = await Promise.all([
        supabase
          .from('planificacion_horarios')
          .select('*')
          .eq('club', clubSel)
          .eq('categoria', categoriaSel)
          .eq('anio', anioSel)
          .order('dia_semana', { ascending: true }),
        supabase
          .from('planificacion_objetivos')
          .select('*')
          .eq('club', clubSel)
          .eq('categoria', categoriaSel)
          .eq('anio', anioSel)
          .order('mes', { ascending: true }),
        supabase
          .from('planificacion_objetivos_individuales')
          .select('*')
          .eq('club', clubSel)
          .eq('categoria', categoriaSel)
          .eq('anio', anioSel),
        supabase
          .from('alumnos')
          .select('id, nombre_completo')
          .eq('club', clubSel)
          .eq('categoria', categoriaSel)
          .order('nombre_completo', { ascending: true }),
      ]);

      setHorarios(horariosData || []);
      setPlanObjetivos(planData || []);
      setAjustesIndividuales(indData || []);
      setAlumnosEquipo(alumnosData || []);
    } catch (err) {
      console.error('Error cargando planificación:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    recargarDatosPlanificacion();
  }, [clubSel, categoriaSel, anioSel]);

  const resumenHoras = useMemo(() => {
    const minutosSemanales = horarios.reduce((acc, h) => acc + (h.minutos_bloque || 0), 0);
    let minutosMesActual = 0;
    let minutosAnioCompleto = 0;

    if (horarios.length > 0) {
      for (let m = 0; m < 12; m++) {
        const diasEnMes = new Date(anioSel, m + 1, 0).getDate();
        let minEsteMes = 0;

        for (let d = 1; d <= diasEnMes; d++) {
          const diaSem = new Date(anioSel, m, d).getDay();
          const bloquesEseDia = horarios.filter(h => h.dia_semana === diaSem);
          bloquesEseDia.forEach(b => {
            minEsteMes += b.minutos_bloque || 0;
          });
        }

        minutosAnioCompleto += minEsteMes;
        if (m + 1 === mesSel) {
          minutosMesActual = minEsteMes;
        }
      }
    }

    const planDelMes = planObjetivos.filter(p => p.mes === mesSel);
    const minutosAsignadosMes = planDelMes.reduce((acc, p) => acc + (p.minutos_planificados || 0), 0);

    return {
      minutosSemanales,
      horasSemanales: (minutosSemanales / 60).toFixed(1),
      minutosMesActual,
      horasMesActual: (minutosMesActual / 60).toFixed(1),
      minutosAnioCompleto,
      horasAnioCompleto: (minutosAnioCompleto / 60).toFixed(1),
      minutosAsignadosMes,
      minutosLibresMes: minutosMesActual - minutosAsignadosMes,
    };
  }, [horarios, planObjetivos, anioSel, mesSel]);

  const handleAgregarHorario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubSel || !categoriaSel) return;

    const [h1, m1] = horaInicio.split(':').map(Number);
    const [h2, m2] = horaFin.split(':').map(Number);
    const diffMinutos = (h2 * 60 + m2) - (h1 * 60 + m1);

    if (diffMinutos <= 0) {
      setMensaje({ tipo: 'error', texto: 'La hora de fin debe ser mayor a la hora de inicio.' });
      return;
    }

    const { error } = await supabase.from('planificacion_horarios').insert([
      {
        club: clubSel,
        categoria: categoriaSel,
        anio: anioSel,
        dia_semana: Number(nuevoDia),
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        minutos_bloque: diffMinutos,
        user_id: userId,
      },
    ]);

    if (error) {
      setMensaje({ tipo: 'error', texto: `Error guardando horario: ${error.message}` });
    } else {
      setMensaje({ tipo: 'exito', texto: 'Horario agregado y disponibilidad recalculada.' });
      recargarDatosPlanificacion();
    }
  };

  const handleEliminarHorario = async (id: string) => {
    await supabase.from('planificacion_horarios').delete().eq('id', id);
    recargarDatosPlanificacion();
  };

  const handleAgregarObjetivoPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubSel || !categoriaSel || !nuevoObjetivo.trim()) return;

    const { error } = await supabase.from('planificacion_objetivos').insert([
      {
        club: clubSel,
        categoria: categoriaSel,
        anio: anioSel,
        mes: mesSel,
        semana_mes: Number(semanaSel),
        objetivo: nuevoObjetivo.trim(),
        minutos_planificados: Number(minutosObjetivo),
        notas: notasObjetivo.trim(),
        user_id: userId,
      },
    ]);

    if (error) {
      setMensaje({ tipo: 'error', texto: `Error guardando objetivo: ${error.message}` });
    } else {
      setMensaje({ tipo: 'exito', texto: 'Objetivo agregado a la planificación del equipo.' });
      setNuevoObjetivo('');
      setNotasObjetivo('');
      recargarDatosPlanificacion();
    }
  };

  const handleEliminarObjetivoPlan = async (id: string) => {
    await supabase.from('planificacion_objetivos').delete().eq('id', id);
    if (planEditandoIndividual?.id === id) setPlanEditandoIndividual(null);
    recargarDatosPlanificacion();
  };

  const handleGuardarAjusteIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planEditandoIndividual || !alumnoIndSel || !objetivoInd.trim()) return;

    const existente = ajustesIndividuales.find(
      a => a.planificacion_id === planEditandoIndividual.id && a.alumno_id === alumnoIndSel
    );

    if (existente) {
      const { error } = await supabase
        .from('planificacion_objetivos_individuales')
        .update({
          objetivo_personalizado: objetivoInd.trim(),
          minutos_planificados: Number(minutosInd),
          motivo: motivoInd.trim(),
        })
        .eq('id', existente.id);

      if (error) {
        setMensaje({ tipo: 'error', texto: `Error actualizando ajuste: ${error.message}` });
        return;
      }
    } else {
      const { error } = await supabase
        .from('planificacion_objetivos_individuales')
        .insert([
          {
            planificacion_id: planEditandoIndividual.id,
            alumno_id: alumnoIndSel,
            club: clubSel,
            categoria: categoriaSel,
            anio: anioSel,
            mes: planEditandoIndividual.mes,
            semana_mes: planEditandoIndividual.semana_mes,
            objetivo_personalizado: objetivoInd.trim(),
            minutos_planificados: Number(minutosInd),
            motivo: motivoInd.trim(),
            user_id: userId,
          },
        ]);

      if (error) {
        setMensaje({ tipo: 'error', texto: `Error guardando ajuste: ${error.message}` });
        return;
      }
    }

    setMensaje({ tipo: 'exito', texto: 'Planificación individual actualizada.' });
    setAlumnoIndSel('');
    setMotivoInd('');
    recargarDatosPlanificacion();
  };

  const handleEliminarAjusteIndividual = async (id: string) => {
    await supabase.from('planificacion_objetivos_individuales').delete().eq('id', id);
    recargarDatosPlanificacion();
  };

  const objetivosVisiblesPeriodo = useMemo(() => {
    return planObjetivos.filter(p => {
      if (p.mes !== mesSel) return false;
      if (semanaSel === 0) return true;
      return p.semana_mes === semanaSel || p.semana_mes === 0;
    });
  }, [planObjetivos, mesSel, semanaSel]);
  return (
    <div className="min-h-screen bg-neutral-950 text-white p-6 md:p-12 font-sans">
      <div className="max-w-7xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-8 shadow-2xl space-y-6">
        
        {/* ENCABEZADO */}
        <div className="border-b border-neutral-800 pb-6 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-emerald-400">TRAINING KEEPER APP</h1>
            <p className="text-neutral-400 text-sm mt-1">Planificación Anual — Horarios Disponibles y Objetivos</p>
          </div>
          <Link
            href="/"
            className="text-xs text-neutral-400 hover:text-emerald-400 border border-neutral-800 px-3 py-1.5 rounded-lg transition-colors bg-neutral-950"
          >
            ← Volver al Menú
          </Link>
        </div>

        {/* ALERTA DE MENSAJES */}
        {mensaje.texto && (
          <div
            className={`p-3 rounded-lg text-xs font-semibold border ${
              mensaje.tipo === 'exito'
                ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60'
                : 'bg-red-950/40 text-red-400 border-red-800/60'
            }`}
          >
            {mensaje.texto}
          </div>
        )}

        {/* BARRA DE CONTEXTO: CLUB + EQUIPO + AÑO */}
        <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">Club</label>
            <select
              value={clubSel}
              onChange={(e) => {
                setClubSel(e.target.value);
                setCategoriaSel('');
                setPlanEditandoIndividual(null);
              }}
              className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100 focus:border-emerald-500/50 focus:outline-none"
            >
              <option value="">-- Seleccionar Club --</option>
              {clubes.map((c, idx) => (
                <option key={idx} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">Equipo / Categoría</label>
            <select
              value={categoriaSel}
              onChange={(e) => {
                setCategoriaSel(e.target.value);
                setPlanEditandoIndividual(null);
              }}
              disabled={!clubSel}
              className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100 focus:border-emerald-500/50 focus:outline-none disabled:opacity-30"
            >
              <option value="">-- Seleccionar Equipo --</option>
              {categoriasDisponibles.map((cat, idx) => (
                <option key={idx} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">Año Planificación</label>
            <select
              value={anioSel}
              onChange={(e) => setAnioSel(Number(e.target.value))}
              className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100 focus:border-emerald-500/50 focus:outline-none"
            >
              {[anioActual - 1, anioActual, anioActual + 1, anioActual + 2].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          <div className="text-right">
            <span className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">Plantel</span>
            <div className="bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs font-mono font-bold text-emerald-400">
              {clubSel && categoriaSel ? `${alumnosEquipo.length} arqueros` : '-'}
            </div>
          </div>
        </div>
        {!clubSel || !categoriaSel ? (
          <div className="bg-neutral-950 p-12 rounded-xl border border-neutral-800 text-center text-neutral-500 text-xs">
            <span className="text-3xl block mb-2">🗓️</span>
            Seleccioná un <strong>Club</strong> y un <strong>Equipo</strong> arriba para configurar sus horarios disponibles y armar su planificación anual.
          </div>
        ) : (
          <>
            {/* TARJETAS DE RESUMEN AUTOMÁTICO DE HORAS DISPONIBLES */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-neutral-950 border border-neutral-800 p-4 rounded-xl">
                <span className="text-[10px] text-neutral-500 uppercase font-bold block">Disponibilidad Semanal</span>
                <span className="text-xl font-extrabold font-mono text-white mt-1 block">
                  {resumenHoras.horasSemanales} hs <span className="text-xs text-neutral-500">({resumenHoras.minutosSemanales}m)</span>
                </span>
              </div>
              <div className="bg-neutral-950 border border-neutral-800 p-4 rounded-xl">
                <span className="text-[10px] text-neutral-500 uppercase font-bold block">
                  Disponible en {MESES.find(m => m.valor === mesSel)?.nombre}
                </span>
                <span className="text-xl font-extrabold font-mono text-emerald-400 mt-1 block">
                  {resumenHoras.horasMesActual} hs <span className="text-xs text-neutral-500">({resumenHoras.minutosMesActual}m)</span>
                </span>
              </div>
              <div className="bg-neutral-950 border border-neutral-800 p-4 rounded-xl">
                <span className="text-[10px] text-neutral-500 uppercase font-bold block">Saldo Libre del Mes</span>
                <span className={`text-xl font-extrabold font-mono mt-1 block ${
                  resumenHoras.minutosLibresMes < 0 ? 'text-red-400' : 'text-amber-400'
                }`}>
                  {resumenHoras.minutosLibresMes} min
                </span>
              </div>
              <div className="bg-neutral-950 border border-neutral-800 p-4 rounded-xl">
                <span className="text-[10px] text-neutral-500 uppercase font-bold block">Total Anual ({anioSel})</span>
                <span className="text-xl font-extrabold font-mono text-neutral-200 mt-1 block">
                  {resumenHoras.horasAnioCompleto} hs
                </span>
              </div>
            </div>

            {/* BLOQUE 1: CONFIGURACIÓN DE HORARIOS SEMANALES */}
            <div className="bg-neutral-950 p-5 rounded-xl border border-neutral-800 space-y-4">
              <div className="text-xs font-bold text-neutral-300 uppercase tracking-wider border-b border-neutral-800 pb-2">
                1. Grilla de Horarios Semanales ({clubSel} — {categoriaSel})
              </div>

              <form onSubmit={handleAgregarHorario} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Día</label>
                  <select
                    value={nuevoDia}
                    onChange={(e) => setNuevoDia(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                  >
                    {DIAS_SEMANA.map((d) => (
                      <option key={d.valor} value={d.valor}>{d.nombre}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Hora Inicio</label>
                  <input
                    type="time"
                    value={horaInicio}
                    onChange={(e) => setHoraInicio(e.target.value)}
                    required
                    className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Hora Fin</label>
                  <input
                    type="time"
                    value={horaFin}
                    onChange={(e) => setHoraFin(e.target.value)}
                    required
                    className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase py-2 px-4 rounded-lg transition-colors"
                >
                  + Agregar Día
                </button>
              </form>
              {horarios.length === 0 ? (
                <p className="text-xs text-neutral-600 italic">Aún no hay días cargados para este equipo.</p>
              ) : (
                <div className="flex flex-wrap gap-2 pt-2">
                  {horarios.map((h) => {
                    const diaTexto = DIAS_SEMANA.find((d) => d.valor === h.dia_semana)?.nombre || '';
                    return (
                      <div
                        key={h.id}
                        className="flex items-center gap-2 bg-neutral-900 border border-neutral-800 px-3 py-1.5 rounded-lg text-xs"
                      >
                        <span className="font-bold text-emerald-400">{diaTexto}</span>
                        <span className="font-mono text-neutral-300">
                          {h.hora_inicio?.slice(0, 5)} a {h.hora_fin?.slice(0, 5)} ({h.minutos_bloque}m)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEliminarHorario(h.id)}
                          className="text-red-400 hover:text-red-300 ml-1 font-bold"
                          title="Eliminar horario"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* BLOQUE 2: PLANIFICACIÓN DE OBJETIVOS (MES / SEMANA) */}
            <div className="bg-neutral-950 p-5 rounded-xl border border-neutral-800 space-y-4">
              <div className="flex flex-wrap justify-between items-center border-b border-neutral-800 pb-3 gap-3">
                <div className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  2. Objetivos Planificados del Equipo
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={mesSel}
                    onChange={(e) => {
                      setMesSel(Number(e.target.value));
                      setPlanEditandoIndividual(null);
                    }}
                    className="text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-emerald-400 font-bold"
                  >
                    {MESES.map((m) => (
                      <option key={m.valor} value={m.valor}>{m.nombre}</option>
                    ))}
                  </select>
                  <select
                    value={semanaSel}
                    onChange={(e) => setSemanaSel(Number(e.target.value))}
                    className="text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-neutral-200"
                  >
                    <option value={0}>Todo el Mes</option>
                    <option value={1}>Semana 1</option>
                    <option value={2}>Semana 2</option>
                    <option value={3}>Semana 3</option>
                    <option value={4}>Semana 4</option>
                    <option value={5}>Semana 5</option>
                  </select>
                </div>
              </div>

              <form onSubmit={handleAgregarObjetivoPlan} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                <div className="md:col-span-2">
                  <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Objetivo a Trabajar</label>
                  <input
                    list="lista-objetivos-plan"
                    value={nuevoObjetivo}
                    onChange={(e) => setNuevoObjetivo(e.target.value)}
                    placeholder="Elegir o escribir objetivo..."
                    required
                    className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                  />
                  <datalist id="lista-objetivos-plan">
                    {objetivosCatalogo.map((obj, i) => (
                      <option key={i} value={obj} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Minutos Asignados</label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={minutosObjetivo}
                    onChange={(e) => setMinutosObjetivo(Number(e.target.value))}
                    required
                    className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Notas (Opcional)</label>
                  <input
                    type="text"
                    value={notasObjetivo}
                    onChange={(e) => setNotasObjetivo(e.target.value)}
                    placeholder="Ej: Énfasis en perfil izquierdo"
                    className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase py-2 px-4 rounded-lg transition-colors"
                >
                  + Planificar
                </button>
              </form>
              {/* TABLA DE OBJETIVOS PLANIFICADOS EN EL PERÍODO */}
              <div className="overflow-x-auto pt-2">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase text-[10px]">
                      <th className="pb-2 w-28">Período</th>
                      <th className="pb-2">Objetivo Grupal</th>
                      <th className="pb-2 text-right w-24">Minutos</th>
                      <th className="pb-2 text-center w-36">Individual</th>
                      <th className="pb-2 text-right w-16">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/50">
                    {objetivosVisiblesPeriodo.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-neutral-600 italic">
                          No hay objetivos planificados para este mes/semana.
                        </td>
                      </tr>
                    ) : (
                      objetivosVisiblesPeriodo.map((p) => {
                        const cantAjustes = ajustesIndividuales.filter(a => a.planificacion_id === p.id).length;
                        return (
                          <tr key={p.id} className="hover:bg-neutral-900/40">
                            <td className="py-2.5 font-mono text-neutral-400">
                              {p.semana_mes === 0 ? 'Todo el Mes' : `Semana ${p.semana_mes}`}
                            </td>
                            <td className="py-2.5 font-bold text-emerald-400">
                              {p.objetivo}
                              {p.notas && <span className="block text-[10px] text-neutral-500 font-normal">{p.notas}</span>}
                            </td>
                            <td className="py-2.5 text-right font-mono font-bold text-neutral-200">{p.minutos_planificados}m</td>
                            <td className="py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setPlanEditandoIndividual(p);
                                  setObjetivoInd(p.objetivo);
                                  setMinutosInd(p.minutos_planificados);
                                }}
                                className="text-[10px] font-bold px-2.5 py-1 rounded bg-neutral-900 border border-neutral-700 hover:border-emerald-500 text-neutral-200"
                              >
                                👤 Arqueros {cantAjustes > 0 ? `(${cantAjustes})` : ''}
                              </button>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleEliminarObjetivoPlan(p.id)}
                                className="text-red-400 hover:text-red-300 font-bold"
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            {/* BLOQUE 3: PERSONALIZACIÓN INDIVIDUAL (ARQUERO X ARQUERO) */}
            {planEditandoIndividual && (
              <div className="bg-neutral-950 p-5 rounded-xl border border-emerald-700/50 space-y-4">
                <div className="flex justify-between items-center border-b border-neutral-800 pb-2">
                  <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                    3. Ajuste Individual (Arquero x Arquero) — Base: {planEditandoIndividual.objetivo}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlanEditandoIndividual(null)}
                    className="text-xs text-neutral-400 hover:text-white"
                  >
                    Cerrar ✕
                  </button>
                </div>

                <form onSubmit={handleGuardarAjusteIndividual} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                  <div>
                    <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Arquero</label>
                    <select
                      value={alumnoIndSel}
                      onChange={(e) => setAlumnoIndSel(e.target.value)}
                      required
                      className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                    >
                      <option value="">-- Elegir Arquero --</option>
                      {alumnosEquipo.map((al) => (
                        <option key={al.id} value={al.id}>{al.nombre_completo}</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Objetivo Específico para este Arquero</label>
                    <input
                      list="lista-objetivos-plan"
                      value={objetivoInd}
                      onChange={(e) => setObjetivoInd(e.target.value)}
                      required
                      className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold">Minutos</label>
                    <input
                      type="number"
                      min={5}
                      step={5}
                      value={minutosInd}
                      onChange={(e) => setMinutosInd(Number(e.target.value))}
                      required
                      className="w-full text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-neutral-100 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase py-2 px-4 rounded-lg transition-colors"
                  >
                    Guardar Ajuste
                  </button>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-2">
                  {alumnosEquipo.map((al) => {
                    const ajuste = ajustesIndividuales.find(
                      (a) => a.planificacion_id === planEditandoIndividual.id && a.alumno_id === al.id
                    );
                    return (
                      <div
                        key={al.id}
                        className={`p-3 rounded-lg border text-xs flex justify-between items-center ${
                          ajuste
                            ? 'bg-emerald-950/20 border-emerald-700/50'
                            : 'bg-neutral-900/60 border-neutral-800'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-neutral-200">{al.nombre_completo}</div>
                          {ajuste ? (
                            <div className="text-[11px] text-emerald-400 font-semibold mt-0.5">
                              ★ {ajuste.objetivo_personalizado} ({ajuste.minutos_planificados}m)
                            </div>
                          ) : (
                            <div className="text-[10px] text-neutral-500 mt-0.5">
                              Plan grupal ({planEditandoIndividual.objetivo})
                            </div>
                          )}
                        </div>
                        {ajuste && (
                          <button
                            type="button"
                            onClick={() => handleEliminarAjusteIndividual(ajuste.id)}
                            className="text-red-400 hover:text-red-300 text-xs font-bold ml-2"
                            title="Volver al plan grupal"
                          >
                            ↺
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}




