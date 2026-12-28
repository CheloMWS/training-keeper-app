import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(request: Request) {
  try {
    const { url, rubros, subrubros } = await request.json();

    if (!url || !url.includes('instagram.com')) {
      return NextResponse.json(
        { error: 'Por favor ingresa un enlace válido de Instagram.' },
        { status: 400 }
      );
    }

    if (!process.env.GEMINI_API_KEY || !process.env.RAPIDAPI_KEY) {
      return NextResponse.json(
        { error: 'Faltan configurar las claves GEMINI_API_KEY o RAPIDAPI_KEY en el servidor.' },
        { status: 500 }
      );
    }

    const rapidHost = process.env.RAPIDAPI_HOST || 'instagram-reels-downloader-api.p.rapidapi.com';
    const rapidRes = await fetch(
      `https://${rapidHost}/download?url=${encodeURIComponent(url.trim())}`,
      {
        method: 'GET',
        headers: {
          'x-rapidapi-key': process.env.RAPIDAPI_KEY,
          'x-rapidapi-host': rapidHost,
        },
      }
    );

    const mediaData = await rapidRes.json();
    console.log('RESPUESTA RAPIDAPI:', JSON.stringify(mediaData, null, 2));

    if (!rapidRes.ok || mediaData?.error) {
      throw new Error(mediaData?.error || mediaData?.message || 'Error al consultar el video en RapidAPI.');
    }

    // Buscamos la URL directa del video (.mp4) en las distintas estructuras que devuelve esta API
    const videoDirectUrl =
      mediaData?.data?.medias?.[0]?.url ||
      mediaData?.medias?.[0]?.url ||
      mediaData?.data?.video_url ||
      mediaData?.video_url ||
      mediaData?.download_url ||
      mediaData?.url ||
      (Array.isArray(mediaData?.data) ? mediaData.data[0]?.url : null) ||
      (Array.isArray(mediaData) ? mediaData[0]?.url : null);

    const captionTexto =
      mediaData?.data?.title ||
      mediaData?.title ||
      mediaData?.data?.caption ||
      mediaData?.caption?.text ||
      '';

    if (!videoDirectUrl) {
      throw new Error('RapidAPI respondió pero no vino la URL del video. Revisa la consola de VS Code.');
    }

    const videoResponse = await fetch(videoDirectUrl);
    if (!videoResponse.ok) {
      throw new Error('Error al descargar el flujo temporal del video.');
    }

    const arrayBuffer = await videoResponse.arrayBuffer();
    const base64Video = Buffer.from(arrayBuffer).toString('base64');

    const nombresRubros: string[] = Array.from(
      new Set((rubros || []).map((r: any) => r.nombre).filter(Boolean))
    );

    const mapaCategorias = (rubros || [])
      .map((r: any) => {
        const objs = (subrubros || [])
          .filter((s: any) => s.rubro_id === r.id)
          .map((s: any) => s.nombre);
        return `- Rubro "${r.nombre}": Objetivos permitidos -> [${objs.join(', ')}]`;
      })
      .join('\n');

    const nombresObjetivos: string[] = Array.from(
      new Set((subrubros || []).map((s: any) => s.nombre).filter(Boolean))
    );

    const prompt = `
Eres un entrenador profesional de arqueros de fútbol. Analiza detalladamente este video de entrenamiento y su descripción original ("${captionTexto}").

Debes clasificar el ejercicio usando ESTRICTAMENTE las combinaciones válidas de Rubro y Objetivo de nuestra base de datos:
${mapaCategorias}

Completa los siguientes campos:
- nombre: Un título técnico, claro y profesional para el ejercicio de arqueros.
- rubro: Debe coincidir EXACTAMENTE con uno de los rubros listados arriba.
- objetivo: Debe coincidir EXACTAMENTE con uno de los objetivos permitidos para ese rubro.
- cantidad_jugadores: Texto breve indicando los participantes (ej: "1 Arquero + 1 Entrenador", "2 Arqueros", "3 Arqueros").
- desarrollo: Descripción paso a paso muy clara (disposición espacial/materiales, secuencia de movimientos, tipo de golpeo/envío y consignas técnicas clave para el arquero).
`;

    const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
      contents: [
        {
          inlineData: {
            mimeType: 'video/mp4',
            data: base64Video,
          },
        },
        prompt,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nombre: { type: Type.STRING },
            rubro: {
              type: Type.STRING,
              ...(nombresRubros.length > 0 ? { enum: nombresRubros } : {}),
            },
            objetivo: {
              type: Type.STRING,
              ...(nombresObjetivos.length > 0 ? { enum: nombresObjetivos } : {}),
            },
            cantidad_jugadores: { type: Type.STRING },
            desarrollo: { type: Type.STRING },
          },
          required: ['nombre', 'rubro', 'objetivo', 'cantidad_jugadores', 'desarrollo'],
        },
      },
    });

    const resultado = JSON.parse(response.text || '{}');

    return NextResponse.json(resultado);
  } catch (error: any) {
    console.error('Error en analizar-instagram:', error);
    return NextResponse.json(
      { error: error.message || 'Ocurrió un error al analizar el video con IA.' },
      { status: 500 }
    );
  }
}

