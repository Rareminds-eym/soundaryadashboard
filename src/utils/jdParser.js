/**
 * Client-side JD Parser & File Text Extractor (.txt, .docx, .pdf, or pasted text)
 * Uses pdfjs-dist for accurate PDF text extraction and native DecompressionStream for DOCX.
 */
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

async function inflateBytes(bytes, format) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

/**
 * Extract plain text from a .docx (ZIP containing word/document.xml)
 */
async function extractDocxText(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  let offset = 0;

  while (offset + 30 < bytes.length) {
    // Local file header signature: 0x04034b50
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const compression = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const fileName = new TextDecoder().decode(bytes.slice(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;

    if (fileName === 'word/document.xml') {
      const compressed = bytes.slice(dataStart, dataEnd);
      let xmlBytes = compressed;
      if (compression === 8) {
        xmlBytes = await inflateBytes(compressed, 'deflate-raw');
      }
      if (!xmlBytes) return '';
      const xml = new TextDecoder('utf-8').decode(xmlBytes);
      return xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    if (compSize === 0 && compression === 8) break;
    offset = dataEnd;
  }
  return '';
}

/**
 * Extract text from PDFs using pdfjs-dist (supports Word/Adobe CID fonts & ToUnicode CMaps)
 */
async function extractPdfText(arrayBuffer) {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pageTexts = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const lines = [];
    let currentLine = '';
    let lastY = null;
    content.items.forEach(item => {
      if (!('str' in item)) return;
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += (currentLine && item.str ? ' ' : '') + item.str;
      }
      if (y !== null) lastY = y;
    });
    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.join('\n'));
  }
  return pageTexts.join('\n\n').trim();
}

export async function extractTextFromJDFile(file) {
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.csv')) {
    return await file.text();
  }
  const buf = await file.arrayBuffer();
  if (name.endsWith('.docx')) {
    const text = await extractDocxText(buf);
    if (!text) throw new Error('Could not extract text from Word file. Try pasting the JD text directly.');
    return text;
  }
  if (name.endsWith('.pdf')) {
    const text = await extractPdfText(buf);
    if (!text || text.length < 20) {
      throw new Error('This PDF appears to be scanned/image-based. Please copy and paste the JD text below.');
    }
    return text;
  }
  throw new Error('Unsupported file type. Please upload a .pdf, .docx, or .txt file, or paste the JD text.');
}

/**
 * Parse raw JD text into structured Rareminds Opportunity fields
 */
export function parseJobDescriptionText(rawText, allCompanies = []) {
  const text = String(rawText || '').trim();
  if (!text) return {};
  const lower = text.toLowerCase();
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const todayFormatted = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
  const result = {
    'JD Description': text,
    'Open Date': todayFormatted,
    'Last Verified On': todayFormatted,
  };

  // 1. Role Title (ignore generic labels like "Job Description" and separator lines like "_____")
  const genericTitles = /^(job\s*description|role\s*overview|about\s*the\s*role|summary|overview|responsibilities)$/i;
  const hasLetters = (s) => /[a-zA-Z]{2,}/.test(String(s || ''));
  const looksLikeCompanyOrSlogan = (s) => /\b(private\s+limited|pvt\.?\s*ltd\.?|limited|llp|inc\.?)\b/i.test(s)
    || /^(?:build\s+your\s+career|career\s+with|welcome\s+to|about\s+)/i.test(s);
  const cleanRoleCandidate = (s) => String(s || '')
    .replace(/^(?:job\s*description|jd)\s*[:\-–]\s*/i, '')
    .replace(/^[_=\-*~•\s]+|[_=\-*~•\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);

  const rolePatterns = [
    /(?:position\s*title|job\s*title|role\s*title|designation)\s*[:\-–]\s*([^\n|]+)/i,
    /(?:^|\n)\s*(?:\d+\)\s*)?(?:position|role)\s*[:\-–]\s*([^\n|]+)/i,
    /(?:job\s*description)\s*[:\-–]\s*([^\n|]+)/i,
  ];
  for (const re of rolePatterns) {
    const m = text.match(re);
    if (m) {
      const candidate = cleanRoleCandidate(m[1]);
      if (candidate && hasLetters(candidate) && !genericTitles.test(candidate)) {
        result['Role Title'] = candidate;
        break;
      }
    }
  }
  if (!result['Role Title']) {
    const firstUseful = lines.find(l => {
      const cleaned = cleanRoleCandidate(l);
      return cleaned.length > 3 && cleaned.length < 80 && hasLetters(cleaned) && !genericTitles.test(cleaned) && !looksLikeCompanyOrSlogan(cleaned);
    });
    if (firstUseful) result['Role Title'] = cleanRoleCandidate(firstUseful);
  }

  // 2. Company matching (check explicit Company/About header first, then corporate suffix or career slogan)
  const compHeaderMatch = text.match(/(?:company\s*name|company|organization|employer)\s*[:\-–]\s*([^\n|]+)/i)
    || text.match(/(?:^|\n)\s*about\s+([A-Z][A-Za-z0-9 &.,'-]{2,50}?)\s*[:\-–]/);
  const corpLineMatch = lines.find(l =>
    l.length >= 4 && l.length <= 90 && hasLetters(l) &&
    /\b(?:private\s+limited|pvt\.?\s*ltd\.?|llp|inc\.?)\b/i.test(l)
  );
  const careerWithMatch = text.match(/(?:build\s+your\s+career\s+with|career\s+with|join)\s+([A-Z][A-Za-z0-9 &.,'-]{2,60})/i);
  const explicitCompText = (
    compHeaderMatch?.[1] ||
    corpLineMatch ||
    careerWithMatch?.[1] ||
    ''
  ).replace(/\s+/g, ' ').trim();

  const sortedCompanies = [...allCompanies].sort((a, b) => String(b['Company Name'] || '').length - String(a['Company Name'] || '').length);
  let matchedComp = null;
  if (explicitCompText) {
    matchedComp = sortedCompanies.find(c => {
      const cn = String(c['Company Name'] || '').trim().toLowerCase();
      return cn.length >= 3 && explicitCompText.toLowerCase().includes(cn);
    });
  }
  if (!matchedComp) {
    matchedComp = sortedCompanies.find(c => {
      const cn = String(c['Company Name'] || '').trim();
      if (cn.length < 4 || cn.toLowerCase() === 'rareminds') return false;
      const escaped = cn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
    });
  }
  if (matchedComp) {
    result['Company ID'] = matchedComp['Company ID'];
    result['Company Name'] = matchedComp['Company Name'];
  } else if (explicitCompText) {
    result['Company Name'] = explicitCompText.slice(0, 80);
  }

  // 3. Opportunity Type
  if (/intern.*full[\s-]*time|post[\s-]*internship|internship\s*to\s*employment|ppo/i.test(text)) {
    result['Opportunity Type'] = 'Internship to Employment';
  } else if (/\bintern(ship)?\b/i.test(text)) {
    result['Opportunity Type'] = 'Internship';
  } else {
    result['Opportunity Type'] = 'Job';
  }

  // 4. Work Mode
  if (/work\s*from\s*home|wfh|\bremote\b/i.test(text)) {
    result['Work Mode'] = 'Remote';
  } else if (/\bhybrid\b/i.test(text)) {
    result['Work Mode'] = 'Hybrid';
  } else if (/work\s*from\s*office|wfo|\bonsite\b|on[\s-]*site/i.test(text)) {
    result['Work Mode'] = 'Onsite';
  }

  // 5. Location
  const locMatch = text.match(/(?:location|city|work\s*location)\s*[:\-–]\s*([^\n|]+)/i);
  if (locMatch) {
    result['Location'] = locMatch[1].trim().slice(0, 80);
  } else {
    const cities = ['Bengaluru', 'Bangalore', 'Mysuru', 'Hyderabad', 'Noida', 'Chennai', 'Mumbai', 'Pune', 'Pan India'];
    const foundCity = cities.find(c => lower.includes(c.toLowerCase()));
    if (foundCity) result['Location'] = foundCity === 'Bangalore' ? 'Bengaluru' : foundCity;
  }

  // 6. Openings Count
  const openMatch = text.match(/(?:openings|vacancies|positions|looking\s*for)\s*[:\-–]?\s*(\d{1,3})/i)
    || text.match(/(\d{1,3})\s*(?:openings|vacancies|interns|positions)/i);
  result['Openings Count'] = openMatch ? parseInt(openMatch[1], 10) : 1;

  // 7. Eligible Programme & Streams
  const hasMba = /\bmba\b|management|pgdm/i.test(text);
  const hasMca = /\bmca\b|computer\s*applications|b\.?tech|software|full\s*stack|react|node|java|python/i.test(text);
  if (hasMba && hasMca) result['Eligible Programme'] = 'MBA and MCA';
  else if (hasMca) result['Eligible Programme'] = 'MCA';
  else if (hasMba) result['Eligible Programme'] = 'MBA';

  const streams = [];
  if (/marketing|digital\s*marketing|sales|business\s*development|brand|seo/i.test(text)) streams.push('Marketing');
  if (/finance|accounting|audit|banking|mortgage|valuation|tally/i.test(text)) streams.push('Finance');
  if (/\bhr\b|human\s*resource|talent\s*acquisition|recruit/i.test(text)) streams.push('HR');
  if (/analytics|data\s*analyst|business\s*analyst|power\s*bi|tableau|mis/i.test(text)) streams.push('Business Analyst');
  if (hasMca) streams.push('MCA');
  if (streams.length > 0) result['Eligible Streams'] = streams.join(', ');

  // 8. Required Skills
  const skillsSection = text.match(/(?:required\s*skills|key\s*skills|skills\s*required|skills)\s*[:\-–]\s*([^\n]+(?:\n[•\-\*][^\n]+)*)/i);
  if (skillsSection) {
    result['Required Skills'] = skillsSection[1].replace(/[•\-\*\n]+/g, ', ').replace(/,\s*,/g, ',').replace(/^,|,$/g, '').trim().slice(0, 250);
  } else {
    const skillDict = ['Excel', 'Microsoft Excel', 'SQL', 'Python', 'Java', 'JavaScript', 'React', 'Node.js', 'HTML', 'CSS', 'Communication', 'Digital Marketing', 'SEO', 'Canva', 'Figma', 'Financial Analysis', 'Accounting', 'Power BI', 'Tableau', 'CRM', 'Sales'];
    const detected = skillDict.filter(sk => lower.includes(sk.toLowerCase()));
    if (detected.length > 0) result['Required Skills'] = detected.join(', ');
  }

  // 9. Eligibility Criteria
  const eligMatch = text.match(/(?:eligibility|qualifications?|preferred\s*experience)\s*[:\-–]\s*([^\n]+(?:\n[•\-\*][^\n]+)*)/i);
  if (eligMatch) {
    result['Eligibility Criteria'] = eligMatch[1].replace(/\n+/g, ' ').trim().slice(0, 250);
  }

  // 10. CTC / Stipend
  const lpaMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?)\s*)?lpa/i);
  const inrYearMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]{5,8})\s*(?:per\s*annum|p\.a\.|ctc)?/i);
  const monthlyMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]{4,6})\s*(?:\/|\s*per\s*)(?:month|pm|p\.m\.)/i);
  if (lpaMatch) {
    const val = Math.round(parseFloat(lpaMatch[2] || lpaMatch[1]) * 100000);
    result['Total CTC'] = val;
    result['Fixed Pay'] = val;
    result['Salary Period/Currency'] = `INR (${lpaMatch[0]})`;
  } else if (monthlyMatch) {
    const mo = parseInt(monthlyMatch[1].replace(/,/g, ''), 10);
    result['Fixed Pay'] = mo * 12;
    result['Total CTC'] = mo * 12;
    result['Salary Period/Currency'] = `INR (₹${mo.toLocaleString('en-IN')} / month)`;
  } else if (inrYearMatch) {
    const yr = parseInt(inrYearMatch[1].replace(/,/g, ''), 10);
    result['Total CTC'] = yr;
    result['Fixed Pay'] = yr;
    result['Salary Period/Currency'] = `INR (₹${yr.toLocaleString('en-IN')} per annum)`;
  }

  return result;
}

/**
 * Parses a JD that may contain multiple positions/roles (e.g. "1) Position : ...", "Position : ...").
 * Returns { isMultiRole, detectedCompanyName, matchedCompany, roles: [{ title, parsed }] }.
 */
export function parseMultiRoleJobDescription(rawText = '', allCompanies = []) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return { isMultiRole: false, detectedCompanyName: '', matchedCompany: null, roles: [] };
  }

  // Detect candidate role-header lines at start of lines
  const lines = text.split('\n');
  const headerRegex = /^\s*(?:\d+\)\s*|\d+\.\s*)?(?:position\s*title|job\s*title|role\s*title|designation|position|role)\s*[:\-–]\s*(.+)$/i;
  const genericTitles = /^(job\s*description|role\s*overview|about\s*the\s*role|summary|overview|responsibilities)$/i;

  const markers = [];
  lines.forEach((line, idx) => {
    const m = line.match(headerRegex);
    if (m) {
      const title = m[1].replace(/\s+/g, ' ').trim();
      if (title && !genericTitles.test(title)) {
        markers.push({ idx, title });
      }
    }
  });

  // Deduplicate adjacent or identical role markers if they are within 2 lines of each other
  const distinctMarkers = [];
  for (const mk of markers) {
    const prev = distinctMarkers[distinctMarkers.length - 1];
    if (!prev || (mk.idx - prev.idx > 2 && mk.title.toLowerCase() !== prev.title.toLowerCase())) {
      distinctMarkers.push(mk);
    }
  }

  const baseParsed = parseJobDescriptionText(text, allCompanies);
  const matchedCompany = baseParsed['Company ID']
    ? allCompanies.find(c => c['Company ID'] === baseParsed['Company ID']) || null
    : null;
  const detectedCompanyName = baseParsed['Company Name'] || '';

  if (distinctMarkers.length <= 1) {
    return {
      isMultiRole: false,
      detectedCompanyName,
      matchedCompany,
      roles: [{ title: baseParsed['Role Title'] || 'Detected Role', parsed: baseParsed }],
    };
  }

  // Shared header context before the first role (usually company name, about company, intro)
  const sharedHeader = lines.slice(0, distinctMarkers[0].idx).join('\n').trim();

  const roles = distinctMarkers.map((mk, i) => {
    const nextIdx = i + 1 < distinctMarkers.length ? distinctMarkers[i + 1].idx : lines.length;
    const sectionBody = lines.slice(mk.idx, nextIdx).join('\n').trim();
    const combinedSection = sharedHeader ? `${sharedHeader}\n\n${sectionBody}` : sectionBody;
    const parsed = parseJobDescriptionText(combinedSection, allCompanies);
    parsed['Role Title'] = mk.title.slice(0, 100);
    if (!parsed['Company ID'] && baseParsed['Company ID']) {
      parsed['Company ID'] = baseParsed['Company ID'];
      parsed['Company Name'] = baseParsed['Company Name'];
    } else if (!parsed['Company Name'] && detectedCompanyName) {
      parsed['Company Name'] = detectedCompanyName;
    }
    return {
      title: parsed['Role Title'],
      parsed,
    };
  });

  return {
    isMultiRole: roles.length > 1,
    detectedCompanyName,
    matchedCompany,
    roles,
  };
}
