'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'

interface EjercicioCatalogo {
  id: string | number
  codigo: string | null
  nombre: string | null
  desarrollo: string | null
  objetivos: string | null
  cantidad_jugadores: string | number | null
  rubro: string | null
  multimedia_url: string | null
  user_id: string | null
}

const MESES_NOMBRE = [
  '', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
]

export default function CentroReportesPage() {
  const router = useRouter()
  const anioActual = new Date().getFullYear()

  const [solapa, setSolapa] = useState<'tactico' | 'asistencia' | 'ejercicios' | 'plan_anual' | 'avance'>('tactico')

  const [clubesDisponibles, setClubesDisponibles] = useState<string[]>([])
  const [equiposDisponibles, setEquiposDisponibles] = useState<string[]>([])
  const [alumnosDisponibles, setAlumnosDisponibles] = useState<any[]>([])

  const [filtroClub, setFiltroClub] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroAlumnoId, setFiltroAlumnoId] = useState('')
  const [filtroAnioPlan, setFiltroAnioPlan] = useState<number>(anioActual)

  const [lineasHistorialTactico, setLineasHistorialTactico] = useState<any[]>([])
  const [totalizadoPorObjetivo, setTotalizadoPorObjetivo] = useState<{ [key: string]: number }>({})
  const [asistenciasConsolidadas, setAsistenciasConsolidadas] = useState<any[]>([])

  const [catalogoEjercicios, setCatalogoEjercicios] = useState<EjercicioCatalogo[]>([])
  const [cargandoEjercicios, setCargandoEjercicios] = useState(false)
  const [filtroObjetivoEj, setFiltroObjetivoEj] = useState('')
  const [filtroRubroEj, setFiltroRubroEj] = useState('')
  const [filtroTextoEj, setFiltroTextoEj] = useState('')
  const [soloConVideo, setSoloConVideo] = useState(false)

  const [planGrupalesDB, setPlanGrupalesDB] = useState<any[]>([])
  const [planIndividualesDB, setPlanIndividualesDB] = useState<any[]>([])
  const [realizadosAnualPorObjetivo, setRealizadosAnualPorObjetivo] = useState<{ [key: string]: number }>({})
  const [cargandoPlanificacion, setCargandoPlanificacion] = useState(false)

  const [cargandoBase, setCargandoBase] = useState(true)
  const [procesandoReporte, setProcesandoReporte] = useState(false)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    async function inicializarReportes() {
      setCargandoBase(true)
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) {
        setCargandoBase(false)
        return
      }

      const { data: misPermisos } = await supabase
        .from('entrenador_permisos')
        .select('club_asignado')
        .eq('user_id', session.user.id)

      if (misPermisos && misPermisos.length > 0) {
        const clubesPermitidos = Array.from(new Set(misPermisos.map(p => p.club_asignado).filter(Boolean))) as string[]
        setClubesDisponibles(clubesPermitidos)
      } else {
        setClubesDisponibles([])
      }
      setCargandoBase(false)
    }
    inicializarReportes()
  }, [supabase])

  useEffect(() => {
    async function cargarCatalogoEjercicios() {
      setCargandoEjercicios(true)
      const { data, error } = await supabase
        .from('ejercicios')
        .select('id, codigo, nombre, desarrollo, objetivos, cantidad_jugadores, rubro, multimedia_url, user_id')
        .order('codigo', { ascending: true })

      if (!error && data) {
        setCatalogoEjercicios(data)
      }
      setCargandoEjercicios(false)
    }
    cargarCatalogoEjercicios()
  }, [supabase])

  useEffect(() => {
    if (!filtroClub) {
      setEquiposDisponibles([])
      setFiltroCategoria('')
      return
    }

    async function cargarCategoriasPermitidas() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) return

      const { data: misCategorias } = await supabase
        .from('entrenador_permisos')
        .select('categoria_asignada')
        .eq('user_id', session.user.id)
        .eq('club_asignado', filtroClub)

      if (misCategorias && misCategorias.length > 0) {
        const cats = Array.from(new Set(misCategorias.map(c => c.categoria_asignada).filter(Boolean))) as string[]
        setEquiposDisponibles(cats)
      } else {
        setEquiposDisponibles([])
      }
    }
    cargarCategoriasPermitidas()
  }, [filtroClub, supabase])

  useEffect(() => {
    if (!filtroClub || !filtroCategoria) {
      setAlumnosDisponibles([])
      setFiltroAlumnoId('')
      return
    }

    async function cargarAlumnos() {
      const { data } = await supabase
        .from('alumnos')
        .select('id, nombre_completo')
        .eq('club', filtroClub)
        .eq('categoria', filtroCategoria)
        .order('nombre_completo', { ascending: true })

      if (data) setAlumnosDisponibles(data)
    }
    cargarAlumnos()
  }, [filtroClub, filtroCategoria, supabase])
  useEffect(() => {
    if (!filtroClub || !filtroCategoria) {
      setLineasHistorialTactico([])
      setTotalizadoPorObjetivo({})
      setAsistenciasConsolidadas([])
      return
    }

    async function ejecutarCalculoReporte() {
      setProcesandoReporte(true)
      try {
        const { data: entros, error: err1 } = await supabase
          .from('entrenamientos')
          .select('id, fecha, objetivo_sesion')
          .eq('club', filtroClub)
          .eq('categoria', filtroCategoria)
          .order('fecha', { ascending: true })

        if (err1 || !entros || entros.length === 0) {
          setLineasHistorialTactico([])
          setTotalizadoPorObjetivo({})
          setAsistenciasConsolidadas([])
          setProcesandoReporte(false)
          return
        }

        const idsEntrenamientos = entros.map(e => e.id)

        const { data: rutinaEjercicios, error: err2 } = await supabase
          .from('entrenamiento_ejercicios')
          .select('entrenamiento_id, duracion_minutos, ejercicios(nombre, objetivos, subrubro)')
          .in('entrenamiento_id', idsEntrenamientos)

        const { data: controlAsistencia, error: err3 } = await supabase
          .from('asistencias')
          .select('entrenamiento_id, alumno_id, presente, alumnos(nombre_completo)')
          .in('entrenamiento_id', idsEntrenamientos)

        if (err2 || err3 || !rutinaEjercicios || !controlAsistencia) {
          setProcesandoReporte(false)
          return
        }

        let lineasProcesadas: any[] = []
        let acumuladorObjetivos: { [key: string]: number } = {}

        const asistenciasFiltradasPorJugador = filtroAlumnoId
          ? controlAsistencia.filter(a => a.alumno_id === filtroAlumnoId)
          : controlAsistencia

        entros.forEach(entrenam => {
          const alumnosPresentesEseDia = asistenciasFiltradasPorJugador.filter(
            a => a.entrenamiento_id === entrenam.id && a.presente
          )

          if (alumnosPresentesEseDia.length > 0) {
            const ejerciciosDeEstaFecha = rutinaEjercicios.filter(re => re.entrenamiento_id === entrenam.id)

            ejerciciosDeEstaFecha.forEach(ejer => {
              const datosEjercicio = ejer.ejercicios as any
              const nombreEj = datosEjercicio?.nombre || 'Ejercicio sin nombre'
              const objetivoEj = datosEjercicio?.objetivos || datosEjercicio?.subrubro || 'General / No especificado'
              const minutos = ejer.duracion_minutos || 0

              lineasProcesadas.push({
                fecha: entrenam.fecha,
                ejercicio: nombreEj,
                objetivo: objetivoEj,
                minutos: minutos,
                alumnos: alumnosPresentesEseDia.map(a => (a.alumnos as any)?.nombre_completo).filter(Boolean).join(', ')
              })

              acumuladorObjetivos[objetivoEj] = (acumuladorObjetivos[objetivoEj] || 0) + minutos
            })
          }
        })

        setLineasHistorialTactico(lineasProcesadas)
        setTotalizadoPorObjetivo(acumuladorObjetivos)

        const listaIdsAlumnos = Array.from(new Set(controlAsistencia.map(a => a.alumno_id)))
        const resumenAsistencia = listaIdsAlumnos.map(alId => {
          const registrosDelAlumno = controlAsistencia.filter(a => a.alumno_id === alId)
          const nombreCom = (registrosDelAlumno[0]?.alumnos as any)?.nombre_completo || 'Arquero Desconocido'
          const totales = registrosDelAlumno.length
          const presentes = registrosDelAlumno.filter(a => a.presente).length
          const ausentes = totales - presentes
          const porcentaje = totales > 0 ? Math.round((presentes / totales) * 100) : 0

          return { id: alId, nombre: nombreCom, totales, presentes, ausentes, porcentaje }
        }).sort((a, b) => b.porcentaje - a.porcentaje)

        setAsistenciasConsolidadas(resumenAsistencia)
      } catch (err) {
        console.error('Error procesando matrices:', err)
      } finally {
        setProcesandoReporte(false)
      }
    }

    ejecutarCalculoReporte()
  }, [filtroClub, filtroCategoria, filtroAlumnoId, supabase])

  useEffect(() => {
    if (solapa !== 'plan_anual' && solapa !== 'avance') return

    async function cargarPlanificacionYAvance() {
      setCargandoPlanificacion(true)
      try {
        let queryPlan = supabase
          .from('planificacion_objetivos')
          .select('*')
          .eq('anio', filtroAnioPlan)
          .order('mes', { ascending: true })

        if (filtroClub) queryPlan = queryPlan.eq('club', filtroClub)
        if (filtroCategoria) queryPlan = queryPlan.eq('categoria', filtroCategoria)

        let queryInd = supabase
          .from('planificacion_objetivos_individuales')
          .select('*')
          .eq('anio', filtroAnioPlan)

        if (filtroClub) queryInd = queryInd.eq('club', filtroClub)
        if (filtroCategoria) queryInd = queryInd.eq('categoria', filtroCategoria)
        if (filtroAlumnoId) queryInd = queryInd.eq('alumno_id', filtroAlumnoId)

        let queryEntros = supabase
          .from('entrenamientos')
          .select('id, fecha, club, categoria')
          .gte('fecha', `${filtroAnioPlan}-01-01`)
          .lte('fecha', `${filtroAnioPlan}-12-31`)

        if (filtroClub) queryEntros = queryEntros.eq('club', filtroClub)
        if (filtroCategoria) queryEntros = queryEntros.eq('categoria', filtroCategoria)

        const [{ data: pData }, { data: indData }, { data: entrosData }] = await Promise.all([
          queryPlan,
          queryInd,
          queryEntros,
        ])

        setPlanGrupalesDB(pData || [])
        setPlanIndividualesDB(indData || [])

        const acumReal: { [key: string]: number } = {}
        if (entrosData && entrosData.length > 0) {
          const idsEnt = entrosData.map(e => e.id)
          const [{ data: rutinas }, { data: asist }] = await Promise.all([
            supabase
              .from('entrenamiento_ejercicios')
              .select('entrenamiento_id, duracion_minutos, ejercicios(objetivos, subrubro)')
              .in('entrenamiento_id', idsEnt),
            supabase
              .from('asistencias')
              .select('entrenamiento_id, alumno_id, presente')
              .in('entrenamiento_id', idsEnt)
              .eq('presente', true),
          ])

          if (rutinas && asist) {
            entrosData.forEach(ent => {
              const presentesEnt = filtroAlumnoId
                ? asist.filter(a => a.entrenamiento_id === ent.id && a.alumno_id === filtroAlumnoId)
                : asist.filter(a => a.entrenamiento_id === ent.id)

              if (presentesEnt.length > 0) {
                const ejs = rutinas.filter(r => r.entrenamiento_id === ent.id)
                ejs.forEach(ej => {
                  const d = ej.ejercicios as any
                  const objNombre = (d?.objetivos || d?.subrubro || 'General').trim()
                  acumReal[objNombre] = (acumReal[objNombre] || 0) + (ej.duracion_minutos || 0)
                })
              }
            })
          }
        }
        setRealizadosAnualPorObjetivo(acumReal)
      } catch (err) {
        console.error('Error cargando avance de planificación:', err)
      } finally {
        setCargandoPlanificacion(false)
      }
    }

    cargarPlanificacionYAvance()
  }, [solapa, filtroAnioPlan, filtroClub, filtroCategoria, filtroAlumnoId, supabase])
  const objetivosEjerciciosUnicos = useMemo(() => {
    const lista = catalogoEjercicios
      .map(e => e.objetivos)
      .filter((o): o is string => Boolean(o && o.trim() !== ''))
    return Array.from(new Set(lista)).sort() as string[]
  }, [catalogoEjercicios])

  const rubrosEjerciciosUnicos = useMemo(() => {
    const lista = catalogoEjercicios
      .map(e => e.rubro)
      .filter((r): r is string => Boolean(r && r.trim() !== ''))
    return Array.from(new Set(lista)).sort() as string[]
  }, [catalogoEjercicios])

  const ejerciciosFiltrados = useMemo(() => {
    const normalizar = (txt: string) =>
      txt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

    const textoBuscado = normalizar(filtroTextoEj.trim())

    return catalogoEjercicios.filter(ej => {
      const cumpleObjetivo = !filtroObjetivoEj || ej.objetivos === filtroObjetivoEj
      const cumpleRubro = !filtroRubroEj || ej.rubro === filtroRubroEj
      const cumpleTexto =
        !textoBuscado ||
        normalizar(ej.nombre || '').includes(textoBuscado) ||
        normalizar(ej.codigo || '').includes(textoBuscado)

      const tieneVideoValido =
        ej.multimedia_url !== null &&
        ej.multimedia_url !== undefined &&
        ej.multimedia_url.trim() !== ''
      const cumpleVideo = !soloConVideo || tieneVideoValido

      return cumpleObjetivo && cumpleRubro && cumpleTexto && cumpleVideo
    })
  }, [catalogoEjercicios, filtroObjetivoEj, filtroRubroEj, filtroTextoEj, soloConVideo])

  const filasPlanificacionAnual = useMemo(() => {
    return planGrupalesDB.map(p => {
      const ajusteAlumno = filtroAlumnoId
        ? planIndividualesDB.find(ind => ind.planificacion_id === p.id && ind.alumno_id === filtroAlumnoId)
        : null

      return {
        id: p.id,
        club: p.club,
        categoria: p.categoria,
        mes: p.mes,
        semana_mes: p.semana_mes,
        objetivo: ajusteAlumno ? ajusteAlumno.objetivo_personalizado : p.objetivo,
        minutos: ajusteAlumno ? ajusteAlumno.minutos_planificados : p.minutos_planificados,
        notas: p.notas,
        esPersonalizado: Boolean(ajusteAlumno),
      }
    })
  }, [planGrupalesDB, planIndividualesDB, filtroAlumnoId])

  const comparativaAvanceObjetivos = useMemo(() => {
    const mapaPlan: { [key: string]: number } = {}

    filasPlanificacionAnual.forEach(item => {
      const clave = (item.objetivo || 'Sin objetivo').trim()
      mapaPlan[clave] = (mapaPlan[clave] || 0) + (item.minutos || 0)
    })

    const todosLosObjetivos = Array.from(
      new Set([...Object.keys(mapaPlan), ...Object.keys(realizadosAnualPorObjetivo)])
    ).sort() as string[]

    return todosLosObjetivos.map(obj => {
      const planMin = mapaPlan[obj] || 0
      const realMin = realizadosAnualPorObjetivo[obj] || 0
      const diferencia = realMin - planMin
      const porcentaje = planMin > 0 ? Math.round((realMin / planMin) * 100) : realMin > 0 ? 100 : 0

      return {
        objetivo: obj,
        planMin,
        realMin,
        diferencia,
        porcentaje,
      }
    }).sort((a, b) => b.planMin - a.planMin)
  }, [filasPlanificacionAnual, realizadosAnualPorObjetivo])

  const exportarEjerciciosCSV = () => {
    const encabezados = ['Código', 'Nombre', 'Objetivos', 'Rubro', 'Cant. Jugadores', 'Desarrollo', 'Multimedia URL']
    const filas = ejerciciosFiltrados.map(ej => [
      `"${(ej.codigo || '').replace(/"/g, '""')}"`,
      `"${(ej.nombre || '').replace(/"/g, '""')}"`,
      `"${(ej.objetivos || '').replace(/"/g, '""')}"`,
      `"${(ej.rubro || '').replace(/"/g, '""')}"`,
      `"${(ej.cantidad_jugadores ?? '').toString().replace(/"/g, '""')}"`,
      `"${(ej.desarrollo || '').replace(/"/g, '""')}"`,
      `"${(ej.multimedia_url || '').replace(/"/g, '""')}"`
    ])
    const contenidoCSV = '\uFEFF' + [encabezados.join(';'), ...filas.map(f => f.join(';'))].join('\n')
    const blob = new Blob([contenidoCSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `catalogo_ejercicios${soloConVideo ? '_con_video' : ''}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportarPlanAnualCSV = () => {
    const encabezados = ['Año', 'Club', 'Equipo', 'Mes', 'Semana', 'Objetivo', 'Minutos Planificados', 'Tipo']
    const filas = filasPlanificacionAnual.map(f => [
      filtroAnioPlan,
      `"${(f.club || '').replace(/"/g, '""')}"`,
      `"${(f.categoria || '').replace(/"/g, '""')}"`,
      `"${MESES_NOMBRE[f.mes] || f.mes}"`,
      f.semana_mes === 0 ? 'Todo el Mes' : `Semana ${f.semana_mes}`,
      `"${(f.objetivo || '').replace(/"/g, '""')}"`,
      f.minutos,
      f.esPersonalizado ? 'Individual' : 'Grupal'
    ])

    const contenidoCSV = '\uFEFF' + [encabezados.join(';'), ...filas.map(r => r.join(';'))].join('\n')
    const blob = new Blob([contenidoCSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `planificacion_anual_${filtroAnioPlan}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white p-3 sm:p-6 md:p-12 pb-20 sm:pb-12 font-sans">
      <div className="max-w-7xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-4 sm:p-8 shadow-2xl space-y-5 sm:space-y-6">
        
        {/* Encabezado Principal */}
        <div className="border-b border-neutral-800 pb-5 sm:pb-6 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-emerald-400">
              TRAINING KEEPER APP
            </h1>
            <p className="text-neutral-400 text-xs sm:text-sm mt-1">
              Centro de Cómputos — Reportes Inteligentes, Planificación y Avance
            </p>
          </div>
          <button 
            type="button"
            onClick={() => router.push('/')} 
            className="w-full sm:w-auto text-xs font-medium text-neutral-400 hover:text-emerald-400 border border-neutral-800 px-3.5 py-2 sm:py-1.5 rounded-lg transition-colors bg-neutral-950 active:scale-95"
          >
            ← Volver al Menú
          </button>
        </div>
        {/* BARRA DE FILTROS SUPERIOR */}
        {solapa !== 'ejercicios' && (
          <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5 sm:gap-4 items-end">
            {(solapa === 'plan_anual' || solapa === 'avance') && (
              <div>
                <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">Año</label>
                <select
                  value={filtroAnioPlan}
                  onChange={(e) => setFiltroAnioPlan(Number(e.target.value))}
                  className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-emerald-400 font-bold focus:outline-none"
                >
                  {[anioActual - 1, anioActual, anioActual + 1, anioActual + 2].map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">
                Club {solapa === 'plan_anual' || solapa === 'avance' ? '(Opcional)' : 'Disponible'}
              </label>
              <select 
                value={filtroClub} onChange={(e) => setFiltroClub(e.target.value)}
                className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-neutral-100 focus:border-emerald-500/50 focus:outline-none"
              >
                <option value="">{solapa === 'plan_anual' || solapa === 'avance' ? '-- Todos los Clubes --' : '-- Seleccionar Club --'}</option>
                {clubesDisponibles.map((club, idx) => (
                  <option key={idx} value={club}>{club}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">
                Equipo / Categoría
              </label>
              <select 
                value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}
                disabled={!filtroClub}
                className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-neutral-100 focus:border-emerald-500/50 focus:outline-none disabled:opacity-30"
              >
                <option value="">{solapa === 'plan_anual' || solapa === 'avance' ? '-- Todos los Equipos --' : '-- Seleccionar Categoría --'}</option>
                {equiposDisponibles.map((cat, idx) => (
                  <option key={idx} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">Foco Arquero</label>
              <select 
                value={filtroAlumnoId} onChange={(e) => setFiltroAlumnoId(e.target.value)}
                disabled={!filtroCategoria}
                className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-neutral-100 focus:border-emerald-500/50 focus:outline-none disabled:opacity-30"
              >
                <option value="">-- Todos los Arqueros --</option>
                {alumnosDisponibles.map((a) => (
                  <option key={a.id} value={a.id}>{a.nombre_completo}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!filtroClub && !filtroCategoria && !filtroAlumnoId}
              onClick={() => { setFiltroClub(''); setFiltroCategoria(''); setFiltroAlumnoId('') }}
              className="w-full text-center py-2.5 sm:py-2 bg-neutral-950 border border-neutral-800 hover:border-neutral-700 text-neutral-400 rounded-lg text-xs font-bold transition-all disabled:opacity-30 tracking-wider uppercase active:scale-95"
            >
              Limpiar Filtros
            </button>
          </div>
        )}

        {/* CONTROLADOR DE PESTAÑAS (5 SOLAPAS ADAPTABLES) */}
        <div className="grid grid-cols-2 sm:flex border-b border-neutral-800 gap-1.5 sm:gap-2 pb-2 sm:pb-0">
          <button
            type="button"
            onClick={() => setSolapa('tactico')}
            className={`px-3 sm:px-4 py-2.5 text-xs font-bold transition-all rounded-lg sm:rounded-none sm:border-b-2 uppercase tracking-wide text-center ${
              solapa === 'tactico' 
                ? 'border-emerald-500 text-emerald-400 bg-emerald-950/20 sm:bg-emerald-950/10 border sm:border-0 sm:border-b-2' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200 bg-neutral-950/60 sm:bg-transparent'
            }`}
          >
            ⏱️ Carga Táctica
          </button>
          <button
            type="button"
            onClick={() => setSolapa('asistencia')}
            className={`px-3 sm:px-4 py-2.5 text-xs font-bold transition-all rounded-lg sm:rounded-none sm:border-b-2 uppercase tracking-wide text-center ${
              solapa === 'asistencia' 
                ? 'border-emerald-500 text-emerald-400 bg-emerald-950/20 sm:bg-emerald-950/10 border sm:border-0 sm:border-b-2' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200 bg-neutral-950/60 sm:bg-transparent'
            }`}
          >
            ✅ Asistencia
          </button>
          <button
            type="button"
            onClick={() => setSolapa('ejercicios')}
            className={`px-3 sm:px-4 py-2.5 text-xs font-bold transition-all rounded-lg sm:rounded-none sm:border-b-2 uppercase tracking-wide text-center ${
              solapa === 'ejercicios' 
                ? 'border-emerald-500 text-emerald-400 bg-emerald-950/20 sm:bg-emerald-950/10 border sm:border-0 sm:border-b-2' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200 bg-neutral-950/60 sm:bg-transparent'
            }`}
          >
            📋 Ejercicios
          </button>
          <button
            type="button"
            onClick={() => setSolapa('plan_anual')}
            className={`px-3 sm:px-4 py-2.5 text-xs font-bold transition-all rounded-lg sm:rounded-none sm:border-b-2 uppercase tracking-wide text-center ${
              solapa === 'plan_anual' 
                ? 'border-emerald-500 text-emerald-400 bg-emerald-950/20 sm:bg-emerald-950/10 border sm:border-0 sm:border-b-2' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200 bg-neutral-950/60 sm:bg-transparent'
            }`}
          >
            📅 Plan Anual
          </button>
          <button
            type="button"
            onClick={() => setSolapa('avance')}
            className={`col-span-2 sm:col-span-1 px-3 sm:px-4 py-2.5 text-xs font-bold transition-all rounded-lg sm:rounded-none sm:border-b-2 uppercase tracking-wide text-center ${
              solapa === 'avance' 
                ? 'border-emerald-500 text-emerald-400 bg-emerald-950/20 sm:bg-emerald-950/10 border sm:border-0 sm:border-b-2' 
                : 'border-transparent text-neutral-400 hover:text-neutral-200 bg-neutral-950/60 sm:bg-transparent'
            }`}
          >
            📈 Avance Plan vs. Real
          </button>
        </div>
        {solapa === 'plan_anual' ? (
          <div className="bg-neutral-950 p-4 sm:p-5 rounded-xl border border-neutral-800 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-neutral-800 pb-3 gap-3">
              <div>
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                  📅 Mapa de Planificación Anual — {filtroAnioPlan}
                </span>
                <span className="text-[11px] text-neutral-500">
                  Alcance: {filtroClub || 'Todos los Clubes'} · {filtroCategoria || 'Todos los Equipos'} · {filtroAlumnoId ? 'Arquero Individual' : 'Vista Grupal'}
                </span>
              </div>
              <button
                type="button"
                onClick={exportarPlanAnualCSV}
                disabled={filasPlanificacionAnual.length === 0}
                className="w-full sm:w-auto px-3.5 py-2 sm:py-1.5 bg-emerald-950/40 border border-emerald-700/50 hover:bg-emerald-900/50 text-emerald-400 rounded-lg text-xs font-bold uppercase disabled:opacity-30 active:scale-95"
              >
                📥 Exportar Excel
              </button>
            </div>

            {cargandoPlanificacion ? (
              <div className="py-10 text-center text-neutral-500 text-xs">Cargando planificación anual...</div>
            ) : filasPlanificacionAnual.length === 0 ? (
              <div className="py-8 text-center text-neutral-600 italic text-xs">
                No hay objetivos planificados para el año y filtros seleccionados.
              </div>
            ) : (
              <>
                {/* 📱 VISTA MÓVIL: TARJETAS (< 768px) */}
                <div className="space-y-3 md:hidden">
                  {filasPlanificacionAnual.map((f) => (
                    <div key={f.id} className="bg-neutral-900 border border-neutral-800/80 p-3.5 rounded-xl space-y-2">
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-mono text-xs text-neutral-300">
                          <strong className="text-white">{MESES_NOMBRE[f.mes]}</strong> · {f.semana_mes === 0 ? 'Todo el Mes' : `Sem ${f.semana_mes}`}
                        </span>
                        <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-800/50 px-2 py-0.5 rounded">
                          {f.minutos} min ({(f.minutos / 60).toFixed(1)}h)
                        </span>
                      </div>
                      <p className="font-bold text-sm text-emerald-400">
                        {f.esPersonalizado && <span className="text-amber-400 mr-1">★ [Individual]</span>}
                        {f.objetivo}
                      </p>
                      <p className="text-xs text-neutral-400">
                        {f.club} — <strong className="text-neutral-200">{f.categoria}</strong>
                      </p>
                      {f.notas && <p className="text-xs text-neutral-500 italic">{f.notas}</p>}
                    </div>
                  ))}
                </div>

                {/* 💻 VISTA ESCRITORIO: TABLA ORIGINAL (>= 768px) */}
                <div className="hidden md:block overflow-x-auto max-h-[450px] overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase text-[10px]">
                        <th className="pb-3">Mes / Semana</th>
                        <th className="pb-3">Club — Equipo</th>
                        <th className="pb-3">Objetivo Planificado</th>
                        <th className="pb-3 text-right">Tiempo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/50">
                      {filasPlanificacionAnual.map((f) => (
                        <tr key={f.id} className="hover:bg-neutral-900/40 text-[11px]">
                          <td className="py-2.5 font-mono text-neutral-300">
                            <span className="font-bold text-white">{MESES_NOMBRE[f.mes]}</span> ·{' '}
                            {f.semana_mes === 0 ? 'Todo el Mes' : `Sem ${f.semana_mes}`}
                          </td>
                          <td className="py-2.5 text-neutral-400">
                            {f.club} — <strong className="text-neutral-200">{f.categoria}</strong>
                          </td>
                          <td className="py-2.5 font-bold text-emerald-400">
                            {f.esPersonalizado && <span className="text-amber-400 mr-1">★ [Individual]</span>}
                            {f.objetivo}
                            {f.notas && <span className="block text-[10px] text-neutral-500 font-normal">{f.notas}</span>}
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-neutral-100">
                            {f.minutos} min ({(f.minutos / 60).toFixed(1)}h)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        ) : solapa === 'avance' ? (
          <div className="bg-neutral-950 p-4 sm:p-5 rounded-xl border border-neutral-800 space-y-4">
            <div className="border-b border-neutral-800 pb-3">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                📈 Avance de Objetivos: Planificado vs. Realizado ({filtroAnioPlan})
              </span>
              <span className="text-[11px] text-neutral-500">
                Cruza los minutos planificados contra los minutos ejecutados en entrenamientos con asistencia registrada.
              </span>
            </div>

            {cargandoPlanificacion ? (
              <div className="py-10 text-center text-neutral-500 text-xs">Calculando cumplimiento de objetivos...</div>
            ) : comparativaAvanceObjetivos.length === 0 ? (
              <div className="py-8 text-center text-neutral-600 italic text-xs">
                No hay datos planificados ni ejecutados para comparar en este filtro.
              </div>
            ) : (
              <>
                {/* 📱 VISTA MÓVIL: TARJETAS DE AVANCE (< 768px) */}
                <div className="space-y-3 md:hidden">
                  {comparativaAvanceObjetivos.map((item, idx) => {
                    const barraAncho = Math.min(item.porcentaje, 100)
                    return (
                      <div key={idx} className="bg-neutral-900 border border-neutral-800/80 p-3.5 rounded-xl space-y-2.5">
                        <div className="flex justify-between items-start gap-2">
                          <h4 className="font-bold text-sm text-neutral-100 leading-snug">{item.objetivo}</h4>
                          <span className="font-mono font-bold text-xs text-neutral-200 bg-neutral-950 border border-neutral-800 px-2 py-0.5 rounded shrink-0">
                            {item.porcentaje}%
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center bg-neutral-950/60 p-2 rounded-lg border border-neutral-800/60 text-[11px]">
                          <div>
                            <span className="text-[9px] text-neutral-500 uppercase block">Plan</span>
                            <span className="font-mono text-neutral-300 font-semibold">{item.planMin}m</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-neutral-500 uppercase block">Real</span>
                            <span className="font-mono text-emerald-400 font-bold">{item.realMin}m</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-neutral-500 uppercase block">Saldo</span>
                            <span className={`font-mono font-bold ${item.diferencia >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {item.diferencia >= 0 ? `+${item.diferencia}m` : `${item.diferencia}m`}
                            </span>
                          </div>
                        </div>

                        <div className="w-full bg-neutral-950 h-2 rounded-full overflow-hidden border border-neutral-800">
                          <div
                            className={`h-full ${
                              item.porcentaje >= 100
                                ? 'bg-emerald-500'
                                : item.porcentaje >= 50
                                  ? 'bg-amber-400'
                                  : 'bg-red-500'
                            }`}
                            style={{ width: `${barraAncho}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* 💻 VISTA ESCRITORIO: TABLA ORIGINAL (>= 768px) */}
                <div className="hidden md:block overflow-x-auto max-h-[450px] overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase text-[10px]">
                        <th className="pb-3">Objetivo Técnico / Táctico</th>
                        <th className="pb-3 text-right w-28">Planificado</th>
                        <th className="pb-3 text-right w-28">Realizado</th>
                        <th className="pb-3 text-right w-24">Saldo</th>
                        <th className="pb-3 w-44 pl-4">Avance (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/50">
                      {comparativaAvanceObjetivos.map((item, idx) => {
                        const barraAncho = Math.min(item.porcentaje, 100)
                        return (
                          <tr key={idx} className="hover:bg-neutral-900/40 text-[11px]">
                            <td className="py-3 font-bold text-neutral-100">{item.objetivo}</td>
                            <td className="py-3 text-right font-mono text-neutral-400">{item.planMin} min</td>
                            <td className="py-3 text-right font-mono font-bold text-emerald-400">{item.realMin} min</td>
                            <td className={`py-3 text-right font-mono font-bold ${item.diferencia >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {item.diferencia >= 0 ? `+${item.diferencia}m` : `${item.diferencia}m`}
                            </td>
                            <td className="py-3 pl-4">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-800">
                                  <div
                                    className={`h-full ${
                                      item.porcentaje >= 100
                                        ? 'bg-emerald-500'
                                        : item.porcentaje >= 50
                                          ? 'bg-amber-400'
                                          : 'bg-red-500'
                                    }`}
                                    style={{ width: `${barraAncho}%` }}
                                  />
                                </div>
                                <span className="font-mono font-bold text-xs w-10 text-right text-neutral-200">
                                  {item.porcentaje}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        ) : solapa === 'ejercicios' ? (
          <div className="space-y-4">
            <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3.5 sm:gap-4 items-end">
              <div>
                <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">
                  Buscar Nombre / Código
                </label>
                <input
                  type="text"
                  value={filtroTextoEj}
                  onChange={(e) => setFiltroTextoEj(e.target.value)}
                  placeholder="Ej: Rebote o COM001..."
                  className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-neutral-100 placeholder:text-neutral-600 focus:border-emerald-500/50 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">
                  Filtrar por Objetivo
                </label>
                <select
                  value={filtroObjetivoEj}
                  onChange={(e) => setFiltroObjetivoEj(e.target.value)}
                  className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-neutral-100 focus:border-emerald-500/50 focus:outline-none"
                >
                  <option value="">-- Todos los Objetivos --</option>
                  {objetivosEjerciciosUnicos.map((obj, idx) => (
                    <option key={idx} value={obj}>{obj}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-neutral-500 uppercase block mb-1 font-semibold tracking-wider">
                  Filtrar por Rubro
                </label>
                <select
                  value={filtroRubroEj}
                  onChange={(e) => setFiltroRubroEj(e.target.value)}
                  className="w-full text-base sm:text-xs rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 sm:py-1.5 text-neutral-100 focus:border-emerald-500/50 focus:outline-none"
                >
                  <option value="">-- Todos los Rubros --</option>
                  {rubrosEjerciciosUnicos.map((rub, idx) => (
                    <option key={idx} value={rub}>{rub}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center h-10 sm:h-[34px] px-3 rounded-lg border border-neutral-800 bg-neutral-900">
                <label className="inline-flex items-center cursor-pointer gap-2 w-full select-none">
                  <input
                    type="checkbox"
                    checked={soloConVideo}
                    onChange={(e) => setSoloConVideo(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-neutral-200">
                    🎥 Solo con Video
                  </span>
                </label>
              </div>

              <div className="flex gap-2 sm:col-span-2 md:col-span-1">
                <button
                  type="button"
                  onClick={() => {
                    setFiltroTextoEj('')
                    setFiltroObjetivoEj('')
                    setFiltroRubroEj('')
                    setSoloConVideo(false)
                  }}
                  disabled={!filtroTextoEj && !filtroObjetivoEj && !filtroRubroEj && !soloConVideo}
                  className="flex-1 text-center py-2.5 sm:py-2 bg-neutral-950 border border-neutral-800 hover:border-neutral-700 text-neutral-400 rounded-lg text-xs font-bold transition-all disabled:opacity-30 uppercase active:scale-95"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={exportarEjerciciosCSV}
                  disabled={ejerciciosFiltrados.length === 0}
                  className="flex-1 text-center py-2.5 sm:py-2 bg-emerald-950/40 border border-emerald-700/50 hover:bg-emerald-900/50 text-emerald-400 rounded-lg text-xs font-bold transition-all disabled:opacity-30 uppercase active:scale-95"
                >
                  📥 Excel
                </button>
              </div>
            </div>

            <div className="bg-neutral-950 p-4 sm:p-5 rounded-xl border border-neutral-800 overflow-hidden">
              <div className="flex justify-between items-center border-b border-neutral-800 pb-2 mb-3">
                <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
                  🎯 Ejercicios Encontrados: <strong className="text-emerald-400">{ejerciciosFiltrados.length}</strong> de {catalogoEjercicios.length}
                </span>
              </div>

              {cargandoEjercicios ? (
                <div className="py-10 text-center text-neutral-500 text-xs">Cargando biblioteca de ejercicios...</div>
              ) : ejerciciosFiltrados.length === 0 ? (
                <div className="py-8 text-center text-neutral-600 italic text-xs">
                  No se encontraron ejercicios que coincidan con los filtros aplicados.
                </div>
              ) : (
                <>
                  {/* 📱 VISTA MÓVIL: TARJETAS (< 768px) */}
                  <div className="space-y-3 md:hidden">
                    {ejerciciosFiltrados.map((ej) => {
                      const tieneVideo = Boolean(ej.multimedia_url && ej.multimedia_url.trim() !== '')
                      return (
                        <div key={ej.id} className="bg-neutral-900 border border-neutral-800/80 p-3.5 rounded-xl space-y-2">
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-mono text-xs font-bold text-neutral-400 bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800">
                              {ej.codigo || '-'}
                            </span>
                            <span className="text-[11px] text-neutral-400">{ej.rubro || '-'}</span>
                          </div>
                          <h4 className="font-bold text-sm text-neutral-100">{ej.nombre || 'Sin nombre'}</h4>
                          <p className="text-xs font-semibold text-emerald-400">🎯 {ej.objetivos || '-'}</p>
                          {ej.desarrollo && (
                            <p className="text-xs text-neutral-400 line-clamp-3 bg-neutral-950/60 p-2 rounded-lg border border-neutral-800/50">
                              {ej.desarrollo}
                            </p>
                          )}
                          <div className="flex justify-between items-center pt-1">
                            <span className="text-[11px] font-mono text-neutral-500">
                              Jugadores: {ej.cantidad_jugadores ?? '-'}
                            </span>
                            {tieneVideo ? (
                              <a
                                href={ej.multimedia_url!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-xs px-3 py-1.5 rounded-lg bg-emerald-950/50 text-emerald-400 border border-emerald-800/50 uppercase active:scale-95"
                              >
                                ▶ Ver Video
                              </a>
                            ) : (
                              <span className="text-[11px] text-neutral-600 italic">Sin video</span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {/* 💻 VISTA ESCRITORIO: TABLA ORIGINAL (>= 768px) */}
                  <div className="hidden md:block overflow-x-auto max-h-[450px] overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase tracking-wider text-[10px]">
                          <th className="pb-3 w-20">Código</th>
                          <th className="pb-3 w-48">Ejercicio</th>
                          <th className="pb-3 w-40">Objetivos</th>
                          <th className="pb-3 w-28">Rubro</th>
                          <th className="pb-3 text-center w-20">Jug.</th>
                          <th className="pb-3">Desarrollo</th>
                          <th className="pb-3 text-right w-28">Video</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800/50">
                        {ejerciciosFiltrados.map((ej) => {
                          const tieneVideo = Boolean(ej.multimedia_url && ej.multimedia_url.trim() !== '')
                          return (
                            <tr key={ej.id} className="hover:bg-neutral-900/40 transition-colors text-[11px] align-top">
                              <td className="py-3 font-mono text-neutral-400">{ej.codigo || '-'}</td>
                              <td className="py-3 font-bold text-neutral-100 pr-2">{ej.nombre || 'Sin nombre'}</td>
                              <td className="py-3 font-bold text-emerald-400 pr-2">{ej.objetivos || '-'}</td>
                              <td className="py-3 text-neutral-300 pr-2">{ej.rubro || '-'}</td>
                              <td className="py-3 text-center font-mono text-neutral-400">{ej.cantidad_jugadores ?? '-'}</td>
                              <td className="py-3 text-neutral-400 max-w-xs pr-3">
                                <p className="line-clamp-2" title={ej.desarrollo || ''}>{ej.desarrollo || '-'}</p>
                              </td>
                              <td className="py-3 text-right">
                                {tieneVideo ? (
                                  <a
                                    href={ej.multimedia_url!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-[10px] px-2.5 py-1 rounded bg-emerald-950/50 text-emerald-400 border border-emerald-800/50 hover:bg-emerald-900/60 transition-colors uppercase"
                                  >
                                    ▶ Ver Video
                                  </a>
                                ) : (
                                  <span className="text-[10px] text-neutral-600 italic">Sin video</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : !filtroClub || !filtroCategoria ? (
          <div className="bg-neutral-950 p-8 sm:p-12 rounded-xl border border-neutral-800 text-center text-neutral-500 text-xs">
            <span className="text-3xl block mb-2">📊</span>
            Por favor, selecciona un Club y una Categoría en la barra superior para procesar las estadísticas del servidor.
          </div>
        ) : procesandoReporte ? (
          <div className="bg-neutral-950 p-8 sm:p-12 rounded-xl border border-neutral-800 text-center text-neutral-500 text-xs">
            Procesando algoritmos y calculando minutos en tiempo real...
          </div>
        ) : solapa === 'tactico' ? (
          /* SOLAPA 1: REPORTE DE CARGA TÁCTICA POR OBJETIVOS Y MINUTOS */
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            
            {/* COLUMNA IZQUIERDA: ACUMULADOS TOTALIZADOS POR OBJETIVO */}
            <div className="lg:col-span-1 bg-neutral-950 p-4 sm:p-5 rounded-xl border border-neutral-800 space-y-3 h-auto lg:h-[450px] overflow-y-auto">
              <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider border-b border-neutral-800 pb-2 mb-1">
                ⏱️ Acumulado por Objetivo
              </div>
              
              {Object.keys(totalizadoPorObjetivo).length === 0 ? (
                <div className="text-neutral-600 text-xs italic py-6">No se registran minutos asignados a objetivos.</div>
              ) : (
                Object.entries(totalizadoPorObjetivo).map(([objetivoKey, minutosTotal], idx) => (
                  <div key={idx} className="bg-neutral-900 border border-neutral-800/80 p-3 rounded-lg flex justify-between items-center gap-2 text-xs">
                    <span className="text-neutral-200 font-bold truncate" title={objetivoKey}>
                      🎯 {objetivoKey}
                    </span>
                    <span className="text-emerald-400 font-extrabold bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-0.5 rounded text-[11px] shrink-0 font-mono">
                      {minutosTotal} min
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* COLUMNA DERECHA: DESGLOSE DETALLADO CRONOLÓGICO */}
            <div className="lg:col-span-2 bg-neutral-950 p-4 sm:p-5 rounded-xl border border-neutral-800 h-auto lg:h-[450px] overflow-y-auto flex flex-col justify-between">
              <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider border-b border-neutral-800 pb-2 mb-3 md:hidden">
                📋 Desglose Cronológico ({lineasHistorialTactico.length})
              </div>

              {lineasHistorialTactico.length === 0 ? (
                <div className="py-8 text-center text-neutral-600 italic text-xs">
                  No se encontraron entrenamientos ejecutados para este criterio.
                </div>
              ) : (
                <>
                  {/* 📱 VISTA MÓVIL: TARJETAS (< 768px) */}
                  <div className="space-y-3 md:hidden">
                    {lineasHistorialTactico.map((linea, idx) => (
                      <div key={idx} className="bg-neutral-900 border border-neutral-800/80 p-3.5 rounded-xl space-y-1.5">
                        <div className="flex justify-between items-center gap-2">
                          <span className="font-mono text-xs text-neutral-400">{linea.fecha}</span>
                          <span className="font-mono text-xs font-bold text-neutral-100 bg-neutral-950 border border-neutral-800 px-2 py-0.5 rounded">
                            {linea.minutos}m
                          </span>
                        </div>
                        <p className="text-xs font-bold text-emerald-400">🎯 {linea.objetivo}</p>
                        <p className="text-sm font-semibold text-neutral-200">{linea.ejercicio}</p>
                        <p className="text-[11px] text-neutral-500 pt-1 border-t border-neutral-800/60">
                          🏃‍♂️ {linea.alumnos}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* 💻 VISTA ESCRITORIO: TABLA ORIGINAL (>= 768px) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase tracking-wider text-[10px]">
                          <th className="pb-3 w-24">Fecha</th>
                          <th className="pb-3 w-40">Objetivo Técnico</th>
                          <th className="pb-3">Ejercicio Táctico</th>
                          <th className="pb-3 text-right w-16">Minutos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800/50">
                        {lineasHistorialTactico.map((linea, idx) => (
                          <tr key={idx} className="hover:bg-neutral-900/40 transition-colors text-[11px]">
                            <td className="py-2.5 font-mono text-neutral-400">{linea.fecha}</td>
                            <td className="py-2.5 font-bold text-emerald-400">{linea.objetivo}</td>
                            <td className="py-2.5 text-neutral-200 font-medium">
                              {linea.ejercicio}
                              <span className="block text-[9px] text-neutral-500 font-normal truncate max-w-xs mt-0.5" title={linea.alumnos}>
                                🏃‍♂️ {linea.alumnos}
                              </span>
                            </td>
                            <td className="py-2.5 text-right font-bold text-neutral-100 font-mono">{linea.minutos}m</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

          </div>
        ) : (
          /* SOLAPA 2: REPORTE DE ASISTENCIA CONSOLIDADA Y RANKING */
          <div className="bg-neutral-950 p-4 sm:p-5 rounded-xl border border-neutral-800 overflow-hidden">
            <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider border-b border-neutral-800 pb-2 mb-3">
              📊 Rendimiento de Asistencia del Plantel
            </div>

            {asistenciasConsolidadas.length === 0 ? (
              <div className="py-8 text-center text-neutral-600 italic text-xs">
                No se registran datos de asistencia cargados en esta división.
              </div>
            ) : (
              <>
                {/* 📱 VISTA MÓVIL: TARJETAS DE PRESENTISMO (< 768px) */}
                <div className="space-y-3 md:hidden">
                  {asistenciasConsolidadas.map((alum) => (
                    <div key={alum.id} className="bg-neutral-900 border border-neutral-800/80 p-3.5 rounded-xl space-y-2.5">
                      <div className="flex justify-between items-center gap-2">
                        <h4 className="font-bold text-sm text-neutral-100 truncate">{alum.nombre}</h4>
                        <span className={`font-extrabold font-mono text-xs px-2.5 py-1 rounded shrink-0 ${
                          alum.porcentaje >= 80 
                            ? 'text-emerald-400 bg-emerald-950/40 border border-emerald-800/50' 
                            : alum.porcentaje >= 50 
                              ? 'text-yellow-400 bg-yellow-950/30 border border-yellow-800/50' 
                              : 'text-red-400 bg-red-950/40 border border-red-800/50'
                        }`}>
                          {alum.porcentaje}%
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-neutral-950/60 p-2 rounded-lg border border-neutral-800/60 text-xs">
                        <div>
                          <span className="text-[9px] text-neutral-500 uppercase block">Totales</span>
                          <span className="font-mono font-semibold text-neutral-300">{alum.totales}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-emerald-500/80 uppercase block">Presentes</span>
                          <span className="font-mono font-bold text-emerald-400">{alum.presentes}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-red-500/80 uppercase block">Ausentes</span>
                          <span className="font-mono font-bold text-red-400">{alum.ausentes}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* 💻 VISTA ESCRITORIO: TABLA ORIGINAL (>= 768px) */}
                <div className="hidden md:block overflow-x-auto max-h-[380px] overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-800 text-neutral-400 font-bold uppercase tracking-wider text-[10px]">
                        <th className="pb-3">Nombre del Arquero</th>
                        <th className="pb-3 text-center w-24">Totales</th>
                        <th className="pb-3 text-center w-24 text-emerald-400">Presentes</th>
                        <th className="pb-3 text-center w-24 text-red-400">Ausentes</th>
                        <th className="pb-3 text-right w-32">Presentismo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/50">
                      {asistenciasConsolidadas.map((alum) => (
                        <tr key={alum.id} className="hover:bg-neutral-900/40 transition-colors text-[12px]">
                          <td className="py-3 font-bold text-neutral-200">{alum.nombre}</td>
                          <td className="py-3 text-center font-medium font-mono text-neutral-400">{alum.totales}</td>
                          <td className="py-3 text-center font-bold font-mono text-emerald-400 bg-emerald-950/10">{alum.presentes}</td>
                          <td className="py-3 text-center font-bold font-mono text-red-400 bg-red-950/10">{alum.ausentes}</td>
                          <td className="py-3 text-right">
                            <span className={`font-extrabold font-mono text-[13px] px-2 py-0.5 rounded ${
                              alum.porcentaje >= 80 
                                ? 'text-emerald-400 bg-emerald-950/30' 
                                : alum.porcentaje >= 50 
                                  ? 'text-yellow-400 bg-yellow-950/20' 
                                  : 'text-red-400 bg-red-950/30'
                            }`}>
                              {alum.porcentaje}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

      </div>
    </div>
  )
}
