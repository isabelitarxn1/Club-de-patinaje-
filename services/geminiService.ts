import { GoogleGenAI } from "@google/genai";

// Per coding guidelines, API key is expected to be in process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const generateReminderMessage = async (studentName: string, expiryDate: string): Promise<string> => {
  const prompt = `
    Eres el administrador de Roller bello, un club de patinaje. Escribe un recordatorio de pago de membresía amigable y conciso para enviar por WhatsApp.
    El mensaje debe ser para un estudiante llamado "${studentName}".
    La membresía del estudiante vence el ${expiryDate}.
    El tono debe ser amable y alentador.
    Incluye un emoji relacionado con el patinaje o la celebración.
    El mensaje debe estar en español.
    No incluyas ninguna introducción como "Claro, aquí tienes...". Solo devuelve el mensaje para el estudiante.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    
    return response.text;
  } catch (error) {
    console.error("Error generating reminder message:", error);
    return "Hubo un error al generar el recordatorio. Por favor, inténtalo de nuevo.";
  }
};