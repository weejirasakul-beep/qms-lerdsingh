/**
 * Vercel Serverless Function — Claude AI Document Analysis Proxy
 * QMS - Lerd Singh Pharmaceutical
 *
 * Endpoint: POST /api/analyze
 * Body: { text: string, apiKey: string }
 * Returns: { result: { module, confidence, summary, fields, method } }
 */

export default async function handler(req, res) {
  // CORS headers — allow requests from any origin (your Vercel domain)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { text, apiKey } = req.body || {};

  if (!text) return res.status(400).json({ error: 'No text provided' });
  if (!apiKey) return res.status(400).json({ error: 'No API key provided' });

  const prompt = `คุณเป็น AI ผู้เชี่ยวชาญระบบ QMS ของโรงงานผลิตยาตามมาตรฐาน PIC/S PE 009-17
วิเคราะห์เอกสารต่อไปนี้แล้วตอบเป็น JSON เท่านั้น ห้ามมีข้อความอื่นนอก JSON (ไม่มี markdown/code block):

เอกสาร:
"""
${text.substring(0, 3500)}
"""

กฎจำแนก module:
- Quality Events: Deviation, OOS, Complaint, ADR, Product Return
- CAPA: Root Cause Analysis, Corrective/Preventive Action
- Change Control: การเปลี่ยนแปลงกระบวนการ/สูตร/เครื่องมือ
- Equipment Validation: Calibration, Qualification (IQ/OQ/PQ), Process Validation
- Risk Register: FMEA, Risk Assessment, RPN
- Drug Recall: การเรียกเก็บยาคืน, Mock Recall

ตอบ JSON (ใส่ null ถ้าไม่พบข้อมูล — ห้ามเดา):
{
  "module": "Quality Events|CAPA|Change Control|Equipment Validation|Risk Register|Drug Recall",
  "confidence": 0.0-1.0,
  "summary": "สรุปสั้น ≤80 ตัวอักษร",
  "fields": {
    "title": "หัวข้อหลักของเอกสาร",
    "description": "รายละเอียดสำคัญ ≤200 ตัวอักษร",
    "date": "YYYY-MM-DD|null",
    "product": "ชื่อผลิตภัณฑ์|null",
    "batch": "Batch/Lot number|null",
    "owner": "ชื่อผู้รับผิดชอบ|null",
    "dept": "แผนก|null",
    "eventType": "Deviation|OOS|Complaint|Return|ADR|null",
    "riskLevel": "Minor|Major|Critical|null",
    "initialAction": "การดำเนินการเบื้องต้น|null",
    "rootCause": "สาเหตุรากเหง้า|null",
    "correction": "immediate action/การแก้ไขเฉพาะหน้า|null",
    "correctiveAction": "corrective action|null",
    "preventiveAction": "preventive action|null",
    "dueDate": "YYYY-MM-DD|null",
    "impact": "ผลกระทบ|null",
    "recallReason": "สาเหตุการเรียกคืน|null",
    "recallClass": "Class I|Class II|Class III|null",
    "quantity": "จำนวนหน่วย (ตัวเลขเท่านั้น)|null",
    "equipName": "ชื่อเครื่องมือ/ระบบ|null",
    "equipType": "Calibration|Qualification (IQ/OQ/PQ)|Validation|null",
    "frequency": "ทุกปี|ทุก 6 เดือน|ทุก 3 ปี|ตามที่กำหนด|null",
    "process": "กระบวนการ|null",
    "hazard": "อันตราย/ความเสี่ยง|null",
    "mitigation": "มาตรการลดความเสี่ยง|null",
    "severity": "2|4|6|null",
    "occurrence": "2|4|6|null",
    "detection": "2|4|6|null"
  }
}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5',
        max_tokens: 2048,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(502).json({ error: 'Claude API error: ' + err });
    }

    const data = await response.json();
    const rawText = data.content?.[0]?.text || '';

    // Strip markdown code fences if present
    const cleaned = rawText.replace(/```(?:json)?\n?/g, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return res.status(200).json({ error: 'JSON parse failed', raw: rawText });
    }

    // Filter null / empty fields
    if (parsed.fields) {
      parsed.fields = Object.fromEntries(
        Object.entries(parsed.fields).filter(([, v]) => v !== null && v !== 'null' && v !== '')
      );
    }

    return res.status(200).json({ result: parsed });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
