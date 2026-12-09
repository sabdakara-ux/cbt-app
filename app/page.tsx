"use client";
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';

// ==========================================
// 0. SUPABASE CLIENT & CONSTANTS
// ==========================================
const supabaseUrl = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) || '';
const supabaseAnonKey = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) || '';
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

const AUTH_STORAGE_KEY = 'cbt_persisted_auth_v1';
const MIN_EXAM_DURATION_SECONDS = 30 * 60;
const AUTOSAVE_BASE_MS = 45000;

const MATH_SYMBOL_GROUPS = [
  { label: 'Pangkat & Indeks', symbols: ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '⁺', '⁻', '⁼', '⁽', '⁾', 'ⁿ', '₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉', '₊', '₋', '₌', '₍', '₎'] },
  { label: 'Operator & Relasi', symbols: ['×', '÷', '±', '∓', '·', '≠', '≈', '≡', '≤', '≥', '<', '>', '∝', '∞'] },
  { label: 'Akar, Pecahan & Kalkulus', symbols: ['√', '∛', '∜', '½', '⅓', '⅔', '¼', '¾', '⅕', '⅖', '⅗', '⅘', '⅙', '⅚', '⅛', '⅜', '⅝', '⅞', '∫', '∬', '∮', '∑', '∏', '∂', '∇', '∆'] },
  { label: 'Sudut & Yunani', symbols: ['°', '∠', '⊥', '∥', '△', '○', 'π', 'θ', 'α', 'β', 'γ', 'δ', 'ε', 'λ', 'μ', 'ρ', 'σ', 'τ', 'φ', 'ω', 'Ω'] },
  { label: 'Himpunan & Logika', symbols: ['∈', '∉', '⊂', '⊃', '⊆', '⊇', '∪', '∩', '∅', '∀', '∃', '∧', '∨', '⇒', '⇔', '¬', '∴'] }
];

const QUESTION_TYPES_LIST: { type: QuestionType; label: string; defaultWeight: number }[] = [
  { type: 'multiple_choice', label: 'Pilihan Ganda', defaultWeight: 1 },
  { type: 'complex_multiple_choice', label: 'PG Kompleks', defaultWeight: 1 },
  { type: 'matching', label: 'Menjodohkan', defaultWeight: 1 },
  { type: 'short_answer', label: 'Jawaban Singkat', defaultWeight: 1 },
  { type: 'essay', label: 'Esai / Uraian', defaultWeight: 5 }
];

// Data Simulasi Bawaan untuk Pratinjau (aktif otomatis jika env Supabase belum disetel)
const DEMO_CLASSES: ClassItem[] = [
  { id: 'cls-1', name: 'X TKJ 1' },
  { id: 'cls-2', name: 'XI RPL 1' }
];
const DEMO_SUBJECTS: SubjectItem[] = [
  { id: 'sub-1', class_id: 'cls-1', code: 'MTK', name: 'Matematika', grade_level: 'X' },
  { id: 'sub-2', class_id: 'cls-2', code: 'BIN', name: 'Bahasa Indonesia', grade_level: 'XI' }
];
const DEMO_STUDENTS: StudentItem[] = [
  { nis: '2026001', name: 'Ahmad Fauzi', classId: 'cls-1', className: 'X TKJ 1' },
  { nis: '2026002', name: 'Siti Aisyah', classId: 'cls-1', className: 'X TKJ 1' },
  { nis: '2026003', name: 'Rizky Pratama', classId: 'cls-2', className: 'XI RPL 1' }
];
const DEMO_TEACHERS: TeacherItem[] = [
  { id: 'tch-1', username: 'guru1', password: '123', name: 'Budi Santoso, S.Pd.', subjectIds: ['sub-1'] }
];
const DEMO_EXAMS: ExamItem[] = [
  { id: 'ex-1', subjectId: 'sub-1', title: 'Sumatif Akhir Semester Matematika', duration_minutes: 90, token: 'UJIAN1', is_active: true, date: '2026-12-07', start_time: '07:30', end_time: '09:00' },
  { id: 'ex-2', subjectId: 'sub-2', title: 'Sumatif Akhir Semester Bahasa Indonesia', duration_minutes: 90, token: 'UJIAN2', is_active: true, date: '2026-12-08', start_time: '09:30', end_time: '11:00' }
];
const DEMO_QUESTIONS: QuestionItem[] = [
  {
    id: 'q-1',
    examId: 'ex-1',
    subjectId: 'sub-1',
    question_type: 'multiple_choice',
    question_text: 'Hasil dari 2<sup>3</sup> + 16 adalah ...',
    payload: { options: ['10', '12', '14', '16', '18'] },
    answer_key: { correct: '12' },
    weight: 40,
    order_num: 1
  },
  {
    id: 'q-2',
    examId: 'ex-1',
    subjectId: 'sub-1',
    question_type: 'essay',
    question_text: 'Jelaskan langkah-langkah penyelesaian persamaan kuadrat x<sup>2</sup> - 5x + 6 = 0!',
    payload: {},
    answer_key: {},
    weight: 60,
    order_num: 2
  }
];
const DEMO_SESSIONS: ExamSessionItem[] = [
  {
    id: 'sess-1',
    examId: 'ex-1',
    nis: '2026001',
    name: 'Ahmad Fauzi',
    className: 'X TKJ 1',
    status: 'completed',
    score: 85,
    violations: 0,
    answers: { 'q-1': '12', 'q-2': 'Difaktorkan menjadi (x - 2)(x - 3) = 0 sehingga x = 2 atau x = 3.' }
  },
  {
    id: 'sess-2',
    examId: 'ex-2',
    nis: '2026003',
    name: 'Rizky Pratama',
    className: 'XI RPL 1',
    status: 'in_progress',
    score: 0,
    violations: 0,
    answers: {}
  }
];

// ==========================================
// 1. INLINE SVG ICONS (COMPACT REGISTRY)
// ==========================================
const IconBase = ({ children, size = 24, className = '', ...props }: any) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    {children}
  </svg>
);

const Clock = (p: any) => <IconBase {...p}><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></IconBase>;
const Calendar = (p: any) => <IconBase {...p}><rect width="18" height="18" x="3" y="4" rx="2" ry="2" /><line x1="16" x2="16" y1="2" y2="6" /><line x1="8" x2="8" y1="2" y2="6" /><line x1="3" x2="21" y1="10" y2="10" /></IconBase>;
const Save = (p: any) => <IconBase {...p}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></IconBase>;
const XCircle = (p: any) => <IconBase {...p}><circle cx="12" cy="12" r="10" /><line x1="15" x2="9" y1="9" y2="15" /><line x1="9" x2="15" y1="9" y2="15" /></IconBase>;
const LayoutGrid = (p: any) => <IconBase {...p}><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></IconBase>;
const LogOut = (p: any) => <IconBase {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" x2="9" y1="12" y2="12" /></IconBase>;
const FileText = (p: any) => <IconBase {...p}><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" /><polyline points="14 2 14 8 20 8" /><line x1="16" x2="8" y1="13" y2="13" /><line x1="16" x2="8" y1="17" y2="17" /><line x1="10" x2="8" y1="9" y2="9" /></IconBase>;
const Users = (p: any) => <IconBase {...p}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></IconBase>;
const PlusCircle = (p: any) => <IconBase {...p}><circle cx="12" cy="12" r="10" /><line x1="12" x2="12" y1="8" y2="16" /><line x1="8" x2="16" y1="12" y2="12" /></IconBase>;
const Edit = (p: any) => <IconBase {...p}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></IconBase>;
const Trash2 = (p: any) => <IconBase {...p}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><line x1="10" x2="10" y1="11" y2="17" /><line x1="14" x2="14" y1="11" y2="17" /></IconBase>;
const UserIcon = (p: any) => <IconBase {...p}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></IconBase>;
const LockIcon = (p: any) => <IconBase {...p}><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></IconBase>;
const ShieldCheck = (p: any) => <IconBase {...p}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></IconBase>;
const Activity = (p: any) => <IconBase {...p}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></IconBase>;
const Download = (p: any) => <IconBase {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></IconBase>;
const RefreshCw = (p: any) => <IconBase {...p}><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></IconBase>;
const Briefcase = (p: any) => <IconBase {...p}><rect width="20" height="14" x="2" y="7" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></IconBase>;
const BookOpen = (p: any) => <IconBase {...p}><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></IconBase>;
const ArrowLeft = (p: any) => <IconBase {...p}><line x1="19" x2="5" y1="12" y2="12" /><polyline points="12 19 5 12 12 5" /></IconBase>;
const ChevronRight = (p: any) => <IconBase {...p}><polyline points="9 18 15 12 9 6" /></IconBase>;
const MenuIcon = (p: any) => <IconBase {...p}><line x1="4" x2="20" y1="12" y2="12" /><line x1="4" x2="20" y1="6" y2="6" /><line x1="4" x2="20" y1="18" y2="18" /></IconBase>;
const CheckSquare = (p: any) => <IconBase {...p}><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></IconBase>;
const ImageIcon = (p: any) => <IconBase {...p}><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></IconBase>;
const SigmaIcon = (p: any) => <IconBase {...p}><path d="M18 7V4H6l6 8-6 8h12v-3" /></IconBase>;
const SlidersIcon = (p: any) => <IconBase {...p}><line x1="4" x2="4" y1="21" y2="14" /><line x1="4" x2="4" y1="10" y2="3" /><line x1="12" x2="12" y1="21" y2="12" /><line x1="12" x2="12" y1="8" y2="3" /><line x1="20" x2="20" y1="21" y2="16" /><line x1="20" x2="20" y1="12" y2="3" /><line x1="1" x2="7" y1="14" y2="14" /><line x1="9" x2="15" y1="8" y2="8" /><line x1="17" x2="23" y1="16" y2="16" /></IconBase>;
const Printer = (p: any) => <IconBase {...p}><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect width="12" height="8" x="6" y="14" /></IconBase>;
const ArrowUpDown = (p: any) => <IconBase {...p}><path d="m21 16-4 4-4-4" /><path d="M17 20V4" /><path d="m3 8 4-4 4 4" /><path d="M7 4v16" /></IconBase>;

// ==========================================
// 2. DATA TYPES & HELPER FUNCTIONS
// ==========================================
type QuestionType = 'multiple_choice' | 'complex_multiple_choice' | 'matching' | 'short_answer' | 'essay';

interface ClassItem { id: string; name: string; }
interface StudentItem { nis: string; name: string; classId: string; className: string; }
interface SubjectItem { id: string; class_id?: string | null; code: string; name: string; grade_level?: string; }
interface TeacherItem { id: string; username: string; password: string; name: string; subjectIds: string[]; }
interface ExamItem { id: string; subjectId: string; title: string; duration_minutes: number; token: string; is_active: boolean; date: string; start_time: string; end_time: string; }
interface QuestionItem { id: string; examId?: string | null; subjectId: string; question_type: QuestionType; question_text: string; payload: any; answer_key: any; weight: number; order_num: number; }
interface ExamSessionItem { id: string; examId: string; nis: string; name: string; className: string; status: string; score: number; violations: number; answers: Record<string, any>; }
interface ClassRecapRow { no: number; nis: string; name: string; className: string; scoresBySubject: Record<string, number | null>; total: number | string; average: string; }

const computeExamEndTimeMs = (startedAtMs: number, durationMinutes: number, examDate?: string | null, endTimeStr?: string | null) => {
  let endTime = startedAtMs + durationMinutes * 60 * 1000;
  if (examDate && endTimeStr) {
    const [y, m, d] = examDate.split('-').map(Number);
    const [endH, endM] = endTimeStr.split(':').map(Number);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d) && !isNaN(endH) && !isNaN(endM)) {
      endTime = Math.min(endTime, new Date(y, m - 1, d, endH, endM, 59).getTime());
    }
  }
  return endTime;
};

const addMinutesToTimeString = (timeStr: string, minutesToAdd: number) => {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (isNaN(h) || isNaN(m)) return timeStr;
  const totalMinutes = Math.min(23 * 60 + 59, Math.max(0, h * 60 + m + minutesToAdd));
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
};

const compressImageToDataUrl = (file: File, maxWidth = 800, quality = 0.82): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(event.target?.result as string);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Gagal memproses file gambar.'));
      img.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

const extractImagesFromHtml = (html: string, single = false) => {
  if (!html) return { text: '', images: [] as string[] };
  const images: string[] = [];
  const clean = html
    .replace(/<div[^>]*>\s*<img[^>]+src=["']([^"']+)["'][^>]*>\s*<\/div>/gi, (_, src) => { if (src && (!single || !images.length)) images.push(src); return ''; })
    .replace(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi, (_, src) => { if (src && (!single || !images.length)) images.push(src); return ''; })
    .trim();
  return { text: clean, images };
};

const extractOptionParts = (raw: string) => {
  const { text, images } = extractImagesFromHtml(raw, true);
  return { text, image: images[0] || '' };
};

const buildOptionHtml = (text: string, image: string) => {
  const cleanText = text.trim();
  const cleanImg = image.trim();
  if (!cleanText && !cleanImg) return '';
  if (!cleanImg) return cleanText;
  const imgTag = `<div class="mt-2"><img src="${cleanImg}" alt="Gambar Pilihan" style="max-width: 240px; max-height: 180px; height: auto; border-radius: 10px;" /></div>`;
  return cleanText ? `${cleanText}${imgTag}` : imgTag;
};

const formatMathHtml = (raw: string) => (raw ? raw.replace(/\^\(([^)]+)\)/g, '<sup>$1</sup>') : '');

const stripHtmlForPlainText = (raw: string) =>
  raw ? formatMathHtml(raw).replace(/<sup>(.*?)<\/sup>/gi, '^($1)').replace(/<sub>(.*?)<\/sub>/gi, '_($1)').replace(/<img[^>]*>/gi, ' [Gambar] ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';

const getQuestionTypeLabel = (type: string) =>
  ({ multiple_choice: 'Pilihan Ganda', complex_multiple_choice: 'PG Kompleks', matching: 'Menjodohkan', short_answer: 'Jawaban Singkat', essay: 'Esai / Uraian' }[type] || type.replace(/_/g, ' '));

const getDefaultWeightForType = (type: string) => (type === 'essay' ? 5 : 1);

const getQuestionWeightValue = (q: any) => {
  const parsed = Number(q?.weight);
  return !isNaN(parsed) && parsed > 0 ? parsed : getDefaultWeightForType(q?.question_type);
};

const extractMatchingItems = (payload: any) => {
  const leftItems: string[] = Array.isArray(payload?.prompts) ? payload.prompts : Array.isArray(payload?.leftItems) ? payload.leftItems : Array.isArray(payload?.pairs) ? payload.pairs.map((p: any) => String(p?.prompt ?? p?.left ?? '')) : [];
  let rightItems: string[] = [];
  for (const key of ['matches', 'answers', 'options', 'targets', 'rightItems', 'choices', 'responses']) {
    if (Array.isArray(payload?.[key])) { rightItems = payload[key].map((v: any) => String(v ?? '')); break; }
  }
  if (!rightItems.length && payload && typeof payload === 'object') {
    const found = Object.entries(payload).find(([k, v]) => !['prompts', 'leftItems', 'pairs'].includes(k) && Array.isArray(v));
    if (found) rightItems = (found[1] as any[]).map((item) => String(item ?? ''));
  }
  if (!rightItems.length && Array.isArray(payload?.pairs)) rightItems = payload.pairs.map((p: any) => String(p?.match ?? p?.answer ?? p?.target ?? p?.right ?? ''));
  return { leftItems, rightItems };
};

const extractMatchingAnswerMap = (answerKey: any) => {
  const map: Record<string, string> = {};
  if (!answerKey) return map;
  if (Array.isArray(answerKey.pairs)) {
    answerKey.pairs.forEach((item: any) => {
      if (!item || typeof item !== 'object') return;
      const left = item.prompt ?? item.left ?? item.question ?? '';
      const otherKey = Object.keys(item).find((k) => !['prompt', 'left', 'question'].includes(k));
      const right = item.match ?? item.answer ?? item.target ?? item.right ?? item.response ?? (otherKey ? String(item[otherKey] ?? '') : '');
      if (left) map[String(left)] = String(right);
    });
  } else if (answerKey.pairs && typeof answerKey.pairs === 'object') {
    Object.entries(answerKey.pairs).forEach(([k, v]) => { map[String(k)] = String(v ?? ''); });
  }
  return map;
};

const evaluateObjectiveQuestion = (q: any, ans: any): number => {
  if (ans === undefined || ans === null) return 0;
  if (q.question_type === 'multiple_choice') return ans === q.answer_key?.correct ? 1 : 0;
  if (q.question_type === 'complex_multiple_choice') {
    const exp: string[] = Array.isArray(q.answer_key?.correct) ? q.answer_key.correct : [];
    const giv: string[] = Array.isArray(ans) ? ans : [];
    return exp.length > 0 && giv.length === exp.length && exp.every((i) => giv.includes(i)) ? 1 : 0;
  }
  if (q.question_type === 'matching') {
    const keyPairs = extractMatchingAnswerMap(q.answer_key);
    const keys = Object.keys(keyPairs);
    if (!keys.length || typeof ans !== 'object') return 0;
    return keys.filter((k) => ans[k] === keyPairs[k]).length / keys.length;
  }
  if (q.question_type === 'short_answer') {
    const exp = String(q.answer_key?.correct || '').trim().toLowerCase();
    const giv = String(ans || '').trim().toLowerCase();
    if (!exp || !giv) return 0;
    if (giv === exp) return 1;
    const expPlain = stripHtmlForPlainText(exp).toLowerCase();
    return expPlain !== '' && stripHtmlForPlainText(giv).toLowerCase() === expPlain ? 1 : 0;
  }
  return 0;
};

const computeTotalSessionScore = (allQuestions: any[], answersMap: Record<string, any>): number => {
  if (!Array.isArray(allQuestions) || !allQuestions.length) return 0;
  const essayScoresMap: Record<string, any> = answersMap?.__essay_scores || {};
  let totalWeight = 0;
  let earnedWeight = 0;

  allQuestions.forEach((q: any) => {
    const w = getQuestionWeightValue(q);
    totalWeight += w;
    if (q.question_type === 'essay') {
      const rawEssay = essayScoresMap[q.id];
      const essayPct = rawEssay !== undefined && rawEssay !== null && rawEssay !== '' && !isNaN(Number(rawEssay))
        ? Math.min(100, Math.max(0, Number(rawEssay))) / 100
        : 0;
      earnedWeight += essayPct * w;
    } else {
      earnedWeight += evaluateObjectiveQuestion(q, answersMap?.[q.id]) * w;
    }
  });

  return totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
};

const isQuestionAnswered = (q: any, val: any): boolean => {
  if (val === undefined || val === null) return false;
  if (q.question_type === 'complex_multiple_choice') return Array.isArray(val) && val.length > 0;
  if (q.question_type === 'matching') return typeof val === 'object' && Object.values(val).some((v: any) => String(v || '').trim() !== '');
  return String(val).trim() !== '';
};

const shuffleArraySeeded = (array: any[], seedString: string) => {
  let seed = seedString.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const res = [...array];
  for (let i = res.length - 1; i > 0; i--) {
    let t = (seed += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (i + 1));
    [res[i], res[j]] = [res[j], res[i]];
  }
  return res;
};

const orderExamQuestionsForStudent = (questionsList: any[], seedString: string) => {
  const nonEssayQuestions = questionsList.filter((q) => q.question_type !== 'essay');
  const essayQuestions = questionsList.filter((q) => q.question_type === 'essay');
  return [...shuffleArraySeeded(nonEssayQuestions, seedString), ...essayQuestions];
};

const downloadExcelFile = (htmlBody: string, fileName: string) => {
  const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="UTF-8" /></head><body>${htmlBody}</body></html>`;
  const url = window.URL.createObjectURL(new Blob(['\uFEFF', doc], { type: 'application/vnd.ms-excel;charset=utf-8;' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};

const escapeHtmlAttr = (str: string) =>
  String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const printParticipantCardsWindow = (
  cardsStudents: StudentItem[],
  examTitle: string,
  academicYear: string,
  examRoom: string,
  examSessionLabel: string
) => {
  if (!cardsStudents.length) return;
  const printWin = window.open('', '_blank', 'width=960,height=780');
  if (!printWin) return;

  const origin = window.location.origin;
  const cardsHtml = cardsStudents
    .map(
      (st) => `
      <div class="card">
        <div class="card-header">
          <img src="${origin}/logo.png" alt="Logo" class="logo" onerror="this.style.display='none'" />
          <div class="header-text">
            <div class="school-name">SMKS ISLAM NURUL JADID</div>
            <div class="exam-title">${escapeHtmlAttr(examTitle || 'KARTU PESERTA UJIAN BERBASIS KOMPUTER (CBT)')}</div>
            <div class="academic-year">Tahun Pelajaran ${escapeHtmlAttr(academicYear || '2026/2027')}</div>
          </div>
        </div>
        <div class="card-body">
          <table class="info-table">
            <tr>
              <td class="label">No. Peserta / NIS</td>
              <td class="colon">:</td>
              <td class="val mono">${escapeHtmlAttr(st.nis)}</td>
            </tr>
            <tr>
              <td class="label">Nama Peserta</td>
              <td class="colon">:</td>
              <td class="val bold">${escapeHtmlAttr(st.name)}</td>
            </tr>
            <tr>
              <td class="label">Kelas</td>
              <td class="colon">:</td>
              <td class="val">${escapeHtmlAttr(st.className || 'Umum')}</td>
            </tr>
            <tr>
              <td class="label">Ruang / Sesi</td>
              <td class="colon">:</td>
              <td class="val">${escapeHtmlAttr(examRoom || '-')} / ${escapeHtmlAttr(examSessionLabel || '-')}</td>
            </tr>
            <tr>
              <td class="label">Username Login</td>
              <td class="colon">:</td>
              <td class="val mono">${escapeHtmlAttr(st.nis)}</td>
            </tr>
          </table>
          <div class="photo-box">
            <span>FOTO<br/>3 x 4</span>
          </div>
        </div>
        <div class="card-footer">
          <div class="note">
            <strong>Catatan:</strong> Kartu peserta wajib dibawa saat ujian berlangsung. Gunakan NIS dan Nama Lengkap sesuai kartu ini untuk login.
          </div>
          <div class="sign-box">
            <div>Kepala Sekolah / Panitia,</div>
            <div class="sign-space"></div>
            <div class="sign-line">______________________</div>
          </div>
        </div>
      </div>`
    )
    .join('');

  printWin.document.open();
  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8" />
      <title>Cetak Kartu Peserta Ujian</title>
      <style>
        @page { size: A4 portrait; margin: 10mm; }
        * { box-sizing: border-box; }
        body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 12px; background: #f1f5f9; color: #0f172a; }
        .toolbar { max-width: 820px; margin: 0 auto 14px auto; display: flex; justify-content: space-between; align-items: center; background: #ffffff; padding: 10px 16px; border-radius: 10px; border: 1px solid #cbd5e1; }
        .toolbar span { font-size: 13px; font-weight: bold; color: #334155; }
        .btn-print { background: #4f46e5; color: #ffffff; border: none; padding: 8px 18px; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 13px; }
        .btn-print:hover { background: #4338ca; }
        .grid { max-width: 820px; margin: 0 auto; display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
        .card { background: #ffffff; border: 1.5px solid #1e293b; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; page-break-inside: avoid; break-inside: avoid; }
        .card-header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #1e293b; padding-bottom: 7px; margin-bottom: 8px; }
        .logo { width: 38px; height: 38px; object-fit: contain; flex-shrink: 0; }
        .header-text { flex: 1; text-align: center; }
        .school-name { font-size: 12px; font-weight: 800; letter-spacing: 0.3px; color: #0f172a; }
        .exam-title { font-size: 10px; font-weight: 700; color: #1e3a8a; margin-top: 2px; text-transform: uppercase; }
        .academic-year { font-size: 9.5px; color: #475569; margin-top: 1px; }
        .card-body { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 8px; }
        .info-table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
        .info-table td { padding: 2.5px 2px; vertical-align: top; }
        .info-table td.label { width: 92px; color: #334155; font-weight: 600; }
        .info-table td.colon { width: 8px; text-align: center; }
        .info-table td.val { color: #0f172a; }
        .info-table td.bold { font-weight: 800; text-transform: uppercase; }
        .info-table td.mono { font-family: 'Courier New', Courier, monospace; font-weight: 800; font-size: 11px; }
        .photo-box { width: 56px; height: 72px; border: 1px dashed #64748b; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 8.5px; color: #64748b; font-weight: bold; flex-shrink: 0; border-radius: 4px; }
        .card-footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #cbd5e1; padding-top: 6px; gap: 8px; }
        .note { font-size: 8.5px; color: #475569; line-height: 1.3; flex: 1; }
        .sign-box { text-align: center; font-size: 9px; color: #1e293b; width: 120px; flex-shrink: 0; }
        .sign-space { height: 24px; }
        .sign-line { font-weight: bold; }
        @media print {
          body { background: #ffffff; padding: 0; }
          .toolbar { display: none !important; }
          .grid { max-width: 100%; gap: 10px; }
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <span>Total Kartu Peserta Siap Cetak: ${cardsStudents.length} Siswa</span>
        <button class="btn-print" onclick="window.print()">Cetak Sekarang (Print)</button>
      </div>
      <div class="grid">
        ${cardsHtml}
      </div>
    </body>
    </html>
  `);
  printWin.document.close();
};

const mapSessionRow = (s: any): ExamSessionItem => ({
  id: s.id, examId: s.exam_id, nis: s.nis, name: s.name, className: s.class_name || 'Umum',
  status: s.status, score: Number(s.score || 0), violations: s.violations || 0, answers: s.answers || {}
});

// ==========================================
// 3. MAIN APP COMPONENT
// ==========================================
export default function CBTApp() {
  const [view, setView] = useState<'login' | 'exam' | 'admin'>('login');
  const [session, setSession] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [teachers, setTeachers] = useState<TeacherItem[]>(DEMO_TEACHERS);
  const [classes, setClasses] = useState<ClassItem[]>(DEMO_CLASSES);
  const [students, setStudents] = useState<StudentItem[]>(DEMO_STUDENTS);
  const [subjects, setSubjects] = useState<SubjectItem[]>(DEMO_SUBJECTS);
  const [exams, setExams] = useState<ExamItem[]>(DEMO_EXAMS);
  const [questions, setQuestions] = useState<QuestionItem[]>(DEMO_QUESTIONS);
  const [examSessions, setExamSessions] = useState<ExamSessionItem[]>(DEMO_SESSIONS);

  const persistAuth = useCallback((nextView: 'login' | 'exam' | 'admin', nextUser: any, nextSession: any) => {
    try {
      if (nextView === 'login') localStorage.removeItem(AUTH_STORAGE_KEY);
      else localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ view: nextView, currentUser: nextUser, session: nextSession }));
    } catch {}
  }, []);

  const fetchAllData = useCallback(async () => {
    if (!supabase) {
      setIsInitializing(false);
      return;
    }
    try {
      const [classesRes, subjectsRes, studentsRes, teachersRes, examsRes, questionsRes, sessionsRes] = await Promise.all([
        supabase.from('classes').select('*').order('name'),
        supabase.from('subjects').select('*').order('name'),
        supabase.from('students').select('*, classes(name)').order('name'),
        supabase.from('teachers').select('*').order('name'),
        supabase.from('exams').select('*').order('created_at', { ascending: false }),
        supabase.from('questions').select('*').order('order_num'),
        supabase.from('exam_sessions').select('*').order('updated_at', { ascending: false })
      ]);
      if (classesRes.error) throw classesRes.error;
      if (subjectsRes.error) throw subjectsRes.error;

      setClasses(classesRes.data || []);
      setSubjects((subjectsRes.data || []).map((s: any) => ({ id: s.id, class_id: s.class_id, code: s.code, name: s.name, grade_level: s.grade_level })));
      setStudents((studentsRes.data || []).map((s: any) => ({ nis: s.nis, name: s.name, classId: s.class_id || '', className: s.classes?.name || 'Umum' })));
      setTeachers((teachersRes.data || []).map((t: any) => ({ id: t.id, username: t.username, password: t.password, name: t.name, subjectIds: t.subject_ids || [] })));
      setExams((examsRes.data || []).map((e: any) => ({ id: e.id, subjectId: e.subject_id, title: e.title, duration_minutes: e.duration_minutes, token: e.token, is_active: e.is_active, date: e.exam_date || '', start_time: e.start_time || '', end_time: e.end_time || '' })));
      setQuestions((questionsRes.data || []).map((q: any) => ({ id: q.id, examId: q.exam_id, subjectId: q.subject_id, question_type: q.question_type, question_text: q.question_text, payload: q.payload || {}, answer_key: q.answer_key || {}, weight: getQuestionWeightValue(q), order_num: q.order_num || 1 })));
      setExamSessions((sessionsRes.data || []).map(mapSessionRow));
      setDbError(null);
    } catch (err: any) {
      setDbError(`Gagal terhubung ke Supabase: ${err.message}`);
    } finally { setIsInitializing(false); }
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
      if (saved?.view === 'admin' && saved.currentUser) {
        setCurrentUser(saved.currentUser);
        setView('admin');
      } else if (saved?.view === 'exam' && saved.session) {
        if (saved.session.endTime && Date.now() > saved.session.endTime) {
          localStorage.removeItem(AUTH_STORAGE_KEY);
          setIsInitializing(false);
        } else {
          setSession(saved.session);
          setView('exam');
          setIsInitializing(false);
        }
      } else {
        setIsInitializing(false);
      }
    } catch {
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'admin') {
      fetchAllData();
    }
  }, [view, fetchAllData]);

  useEffect(() => {
    if (!supabase || view !== 'admin') return;
    const channel = supabase.channel('realtime-exam-sessions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_sessions' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const mapped = mapSessionRow(payload.new);
          setExamSessions((prev) => prev.some((i) => i.id === mapped.id) ? prev : [mapped, ...prev]);
        } else if (payload.eventType === 'UPDATE') {
          const mapped = mapSessionRow(payload.new);
          setExamSessions((prev) => prev.map((i) => i.id === mapped.id ? { ...i, status: mapped.status, score: mapped.score, violations: mapped.violations, answers: mapped.answers } : i));
        } else if (payload.eventType === 'DELETE') {
          setExamSessions((prev) => prev.filter((i) => i.id !== (payload.old as any).id));
        }
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [view]);

  if (isInitializing) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 font-sans text-slate-600">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="font-bold text-lg text-slate-800">Menghubungkan ke Server Database...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      {!supabase && (
        <div className="bg-indigo-50 border-b border-indigo-200 text-indigo-800 px-4 py-2 text-xs text-center font-semibold">
          Mode Pratinjau Aktif — Login Admin: <strong>admin / admin</strong> • Login Guru: <strong>guru1 / 123</strong> • Login Siswa Token: <strong>UJIAN1</strong>
        </div>
      )}
      {dbError && <div className="bg-red-50 border-b border-red-200 text-red-700 px-4 py-3 text-sm text-center font-medium">{dbError}</div>}

      {view === 'login' && (
        <LoginView
          exams={exams}
          subjects={subjects}
          students={students}
          teachers={teachers}
          onStudentLogin={(sess: any) => { setSession(sess); setView('exam'); persistAuth('exam', null, sess); }}
          onAdminLogin={() => { const u = { role: 'admin' }; setIsInitializing(true); setCurrentUser(u); setView('admin'); persistAuth('admin', u, null); }}
          onTeacherLogin={(t: any) => { const u = { role: 'teacher', ...t }; setIsInitializing(true); setCurrentUser(u); setView('admin'); persistAuth('admin', u, null); }}
        />
      )}

      {view === 'exam' && (
        <ExamView
          session={session}
          exams={exams}
          demoQuestions={questions}
          onFinish={(finalScore?: number, finalAnswers?: Record<string, any>) => {
            if (!supabase && session && finalScore !== undefined) {
              setExamSessions((prev) => {
                const exists = prev.some((s) => s.id === session.sessionId);
                if (exists) return prev.map((s) => s.id === session.sessionId ? { ...s, status: 'completed', score: finalScore, answers: finalAnswers || s.answers } : s);
                return [{ id: session.sessionId, examId: session.examId, nis: session.nis, name: session.name, className: session.className, status: 'completed', score: finalScore, violations: 0, answers: finalAnswers || {} }, ...prev];
              });
            }
            setSession(null);
            setView('login');
            persistAuth('login', null, null);
          }}
        />
      )}

      {view === 'admin' && (
        <AdminDashboard
          currentUser={currentUser} teachers={teachers} setTeachers={setTeachers} classes={classes} setClasses={setClasses}
          students={students} setStudents={setStudents} subjects={subjects} setSubjects={setSubjects}
          exams={exams} setExams={setExams} questions={questions} setQuestions={setQuestions}
          examSessions={examSessions} setExamSessions={setExamSessions} onRefresh={fetchAllData}
          onBack={() => { setCurrentUser(null); setView('login'); persistAuth('login', null, null); }}
        />
      )}
    </div>
  );
}

// ==========================================
// 4. LOGIN VIEW
// ==========================================
function LoginView({ exams = [], subjects = [], students = [], teachers = [], onStudentLogin, onAdminLogin, onTeacherLogin }: any) {
  const [loginType, setLoginType] = useState<'student' | 'teacher' | 'admin'>('student');
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (loginType === 'admin') {
        if (username === 'admin' && password === 'admin') onAdminLogin();
        else setError('Username atau password admin salah!');
      } else if (loginType === 'teacher') {
        if (!supabase) {
          const found = teachers.find((t: TeacherItem) => t.username === username.trim() && t.password === password);
          if (!found) { setError('Username atau password guru salah!'); return; }
          onTeacherLogin(found);
          return;
        }
        const { data: teacherData, error: teacherErr } = await supabase
          .from('teachers')
          .select('*')
          .eq('username', username.trim())
          .eq('password', password)
          .maybeSingle();
        if (teacherErr || !teacherData) {
          setError('Username atau password guru salah!');
          return;
        }
        onTeacherLogin({
          id: teacherData.id,
          username: teacherData.username,
          password: teacherData.password,
          name: teacherData.name,
          subjectIds: teacherData.subject_ids || []
        });
      } else {
        if (!supabase) {
          const ex = exams.find((item: ExamItem) => item.token === token.toUpperCase() && item.is_active);
          if (!ex) { setError('Token ujian tidak valid! (Coba token: UJIAN1)'); return; }
          if (!nis.trim() || !name.trim()) { setError('NIS dan Nama wajib diisi!'); return; }
          const sub = subjects.find((s: SubjectItem) => s.id === ex.subjectId);
          const st = students.find((s: StudentItem) => s.nis === nis.trim());
          if (students.length > 0 && !st) {
            setError('NIS tidak terdaftar di sistem! Periksa kembali nomor peserta Anda.');
            return;
          }
          if (sub?.class_id && st && st.classId !== sub.class_id) {
            setError(`Token ini bukan untuk kelas Anda (${st.className}). Pastikan Anda memasukkan token sesuai jadwal kelas Anda!`);
            return;
          }
          const startedAtMs = Date.now() - MIN_EXAM_DURATION_SECONDS * 1000;
          onStudentLogin({
            sessionId: `demo-sess-${Date.now()}`,
            examId: ex.id,
            subjectId: ex.subjectId,
            nis: nis.trim(),
            name: name.trim(),
            className: st?.className || 'X TKJ 1',
            examTitle: ex.title,
            subjectName: sub?.name || 'Matematika',
            duration: ex.duration_minutes,
            startedAt: startedAtMs,
            endTime: Date.now() + ex.duration_minutes * 60 * 1000,
            initialAnswers: {},
            initialViolations: 0
          });
          return;
        }
        const { data: examData, error: examErr } = await supabase.from('exams').select('*').eq('token', token.toUpperCase()).eq('is_active', true).maybeSingle();
        if (examErr || !examData) { setError('Token ujian tidak valid atau ujian belum aktif!'); return; }
        if (!nis.trim() || !name.trim()) { setError('NIS dan Nama wajib diisi!'); return; }

        if (examData.exam_date || examData.start_time || examData.end_time) {
          const now = new Date();
          const curDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const curTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
          const startStr = examData.start_time?.substring(0, 5) || '00:00';
          const endStr = examData.end_time?.substring(0, 5) || '23:59';
          const fmtDate = examData.exam_date ? new Date(examData.exam_date + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Hari ini';

          if (examData.exam_date && curDate < examData.exam_date) { setError(`Ujian belum dimulai! Jadwal ujian pada ${fmtDate}, pukul ${startStr} - ${endStr}.`); return; }
          if (examData.exam_date && curDate > examData.exam_date) { setError(`Tanggal ujian telah berakhir! Jadwal ujian pada ${fmtDate}, pukul ${startStr} - ${endStr}.`); return; }
          if (examData.start_time && curTime < startStr) { setError(`Sesi ujian belum dibuka! Silakan masuk pada pukul ${startStr} - ${endStr} (${fmtDate}).`); return; }
          if (examData.end_time && curTime > endStr) { setError(`Waktu jadwal ujian telah berakhir! Batas pengerjaan sampai pukul ${endStr} (${fmtDate}).`); return; }
        }

        const [existingSessionRes, subjectRes, studentRes] = await Promise.all([
          supabase.from('exam_sessions').select('*').eq('exam_id', examData.id).eq('nis', nis.trim()).maybeSingle(),
          supabase.from('subjects').select('name, class_id').eq('id', examData.subject_id).maybeSingle(),
          supabase.from('students').select('nis, name, class_id, classes(name)').eq('nis', nis.trim()).maybeSingle()
        ]);

        const studentData = studentRes.data as any;
        if (!studentData) {
          setError('NIS tidak terdaftar di sistem! Periksa kembali nomor peserta Anda.');
          return;
        }

        const subjectData = subjectRes.data as any;
        const resolvedClassName = studentData?.classes?.name || 'Umum';
        if (subjectData?.class_id && studentData.class_id !== subjectData.class_id) {
          setError(`Token ujian ini bukan untuk kelas Anda (${resolvedClassName}). Pastikan Anda memasukkan token sesuai jadwal ujian kelas Anda!`);
          return;
        }

        const existingSession = existingSessionRes.data;
        if (existingSession && ['completed', 'locked'].includes(existingSession.status)) {
          setError('Anda sudah menyelesaikan atau terkunci dari ujian ini! Silakan hubungi Guru/Admin.');
          return;
        }

        const subjectName = subjectData?.name || 'Mata Pelajaran';
        let activeSessionId = existingSession?.id;
        let startedAtMs = existingSession?.started_at ? new Date(existingSession.started_at).getTime() : Date.now();

        if (!existingSession) {
          const { data: newSession, error: insertErr } = await supabase.from('exam_sessions')
            .insert({ exam_id: examData.id, nis: nis.trim(), name: name.trim(), class_name: resolvedClassName, status: 'in_progress', answers: {} })
            .select().single();
          if (insertErr || !newSession) { setError(`Gagal memulai sesi ujian: ${insertErr?.message || 'Error tidak diketahui'}`); return; }
          activeSessionId = newSession.id;
          startedAtMs = newSession.started_at ? new Date(newSession.started_at).getTime() : Date.now();
        }

        const endTime = computeExamEndTimeMs(startedAtMs, examData.duration_minutes, examData.exam_date, examData.end_time);

        onStudentLogin({
          sessionId: activeSessionId, examId: examData.id, subjectId: examData.subject_id,
          nis: nis.trim(), name: name.trim(), className: resolvedClassName,
          examTitle: examData.title, subjectName,
          duration: examData.duration_minutes, startedAt: startedAtMs, endTime,
          initialAnswers: existingSession?.answers || {}, initialViolations: existingSession?.violations || 0
        });
      }
    } catch (err: any) { setError(err.message || 'Terjadi kesalahan saat masuk.'); } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-100 via-indigo-50/40 to-blue-100/50 relative overflow-hidden">
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none select-none z-0">
        <img src="/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} className="w-[420px] h-[420px] md:w-[560px] md:h-[560px] object-contain opacity-[0.08]" />
      </div>

      <div className="w-full flex items-center justify-center p-4 md:p-8 z-10">
        <div className="w-full max-w-5xl flex flex-col md:flex-row bg-white/60 backdrop-blur-xl rounded-3xl shadow-2xl overflow-hidden border border-white/40">
          <div className="hidden md:flex md:w-1/2 bg-gradient-to-br from-indigo-600 to-blue-700 p-12 flex-col justify-between relative overflow-hidden text-white">
            <img src="/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} className="absolute inset-0 m-auto w-80 h-80 object-contain opacity-10 pointer-events-none select-none" />
            <div className="relative z-10">
              <div className="w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center mb-8 shadow-lg border border-white/30"><ShieldCheck size={36} className="text-white" /></div>
              <h1 className="text-4xl font-extrabold mb-4 leading-tight">Sistem Ujian<br />SMKS ISLAM NURUL JADID</h1>
              <p className="text-indigo-100 text-lg">Masukan Nomer Peserta, Nama dan Token.</p>
            </div>
            <div className="relative z-10 bg-white/10 p-4 rounded-xl border border-white/20 mt-8 backdrop-blur-sm">
              <p className="text-sm font-bold mb-1 text-white">Tata Tertib Peserta Ujian:</p>
              <p className="text-xs text-indigo-100 leading-relaxed">Gunakan token resmi dari pengawas ruangan. Dilarang berpindah tab atau membuka aplikasi lain selama ujian berlangsung.</p>
            </div>
            <div className="absolute -bottom-24 -right-24 w-96 h-96 border-[40px] border-white/5 rounded-full" />
            <div className="absolute -top-12 -left-12 w-48 h-48 border-[20px] border-white/5 rounded-full" />
          </div>

          <div className="w-full md:w-1/2 p-8 md:p-12">
            <div className="text-center md:text-left mb-8">
              <h2 className="text-2xl font-extrabold text-slate-800">Selamat Datang</h2>
              <p className="text-slate-500 font-medium">Silakan masuk ke akun Anda</p>
            </div>

            <div className="flex p-1 bg-slate-100 rounded-xl mb-8">
              {(['student', 'teacher', 'admin'] as const).map((role) => (
                <button key={role} onClick={() => setLoginType(role)} className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${loginType === role ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {role === 'student' ? 'Siswa' : role === 'teacher' ? 'Guru' : 'Admin'}
                </button>
              ))}
            </div>

            {error && (
              <div className="mb-6 p-4 bg-red-50 text-red-600 text-sm font-semibold rounded-xl border border-red-100 flex items-start">
                <XCircle className="shrink-0 mr-2" size={18} /><span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {loginType === 'student' ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">NIS / No Peserta</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none"><UserIcon size={18} className="text-slate-400" /></div>
                      <input required type="text" className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all font-medium" value={nis} onChange={e => setNis(e.target.value)} placeholder="Masukkan NIS" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">Nama Lengkap</label>
                    <input required type="text" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all font-medium" value={name} onChange={e => setName(e.target.value)} placeholder="Nama Siswa" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">Token Ujian</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none"><LockIcon size={18} className="text-slate-400" /></div>
                      <input required type="text" className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all font-mono font-bold tracking-widest text-lg uppercase" maxLength={6} value={token} onChange={e => setToken(e.target.value.toUpperCase())} placeholder="XXXXXX" />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">Username {loginType === 'admin' ? 'Admin' : 'Guru'}</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none"><UserIcon size={18} className="text-slate-400" /></div>
                      <input required type="text" className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all font-medium" value={username} onChange={e => setUsername(e.target.value)} placeholder={loginType === 'admin' ? 'Username admin' : 'Username guru'} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wide">Password</label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none"><LockIcon size={18} className="text-slate-400" /></div>
                      <input required type="password" className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition-all font-medium" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
                    </div>
                  </div>
                </>
              )}
              <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-bold py-3.5 rounded-xl hover:from-indigo-700 hover:to-blue-700 shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 disabled:opacity-70 disabled:transform-none mt-4">
                {loading ? 'Memproses...' : (loginType === 'student' ? 'Mulai Ujian' : 'Masuk Dashboard')}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// 5. EXAM VIEW & ANTI-CHEAT
// ==========================================
function ExamView({ session, exams = [], demoQuestions = [], onFinish }: any) {
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, any>>(session.initialAnswers || {});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [endTimeMs, setEndTimeMs] = useState<number>(() => session.endTime || Date.now() + session.duration * 60 * 1000);
  const [timeLeft, setTimeLeft] = useState(() => session.endTime ? Math.max(0, Math.floor((session.endTime - Date.now()) / 1000)) : session.duration * 60);
  const [startedAtMs, setStartedAtMs] = useState(() => session.startedAt || Date.now());
  const [finishWaitLeft, setFinishWaitLeft] = useState(() => Math.max(0, MIN_EXAM_DURATION_SECONDS - Math.floor((Date.now() - (session.startedAt || Date.now())) / 1000)));
  const [syncStatus, setSyncStatus] = useState<'Tersimpan' | 'Menyimpan...' | 'Offline'>('Tersimpan');
  const [violations, setViolations] = useState(session.initialViolations || 0);
  const [isLocked, setIsLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmModal, setConfirmModal] = useState(false);
  const [alertModal, setAlertModal] = useState<{ title: string; message: string; onClose?: () => void } | null>(null);

  const hasUnsavedChangesRef = useRef(false);
  const isSyncingRef = useRef(false);
  const answersRef = useRef<Record<string, any>>(session.initialAnswers || {});
  const violationsRef = useRef(session.initialViolations || 0);
  const startedAtRef = useRef<number>(session.startedAt || Date.now());
  const endTimeRef = useRef<number>(session.endTime || Date.now() + session.duration * 60 * 1000);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { violationsRef.current = violations; }, [violations]);
  useEffect(() => { startedAtRef.current = startedAtMs; }, [startedAtMs]);
  useEffect(() => { endTimeRef.current = endTimeMs; }, [endTimeMs]);

  const applyExamScheduleUpdate = useCallback((durationMinutes: number, examDate?: string | null, examEndTime?: string | null, notify = false) => {
    const updatedEndMs = computeExamEndTimeMs(startedAtRef.current, durationMinutes, examDate, examEndTime);
    const diffMinutes = Math.round((updatedEndMs - endTimeRef.current) / 60000);
    if (updatedEndMs !== endTimeRef.current) {
      endTimeRef.current = updatedEndMs;
      setEndTimeMs(updatedEndMs);
      setTimeLeft(Math.max(0, Math.floor((updatedEndMs - Date.now()) / 1000)));
      try {
        const saved = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
        if (saved?.view === 'exam' && saved.session) {
          saved.session.duration = durationMinutes;
          saved.session.endTime = updatedEndMs;
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(saved));
        }
      } catch {}
      if (notify && diffMinutes > 0) {
        setAlertModal({
          title: 'Penambahan Waktu Ujian',
          message: `Pengawas / Admin telah menambahkan waktu ujian sebesar +${diffMinutes} menit karena kendala teknis. Sisa waktu Anda telah diperbarui secara otomatis.`
        });
      }
    }
  }, []);

  useEffect(() => {
    const loadQuestions = async () => {
      if (!supabase) {
        const subQs = demoQuestions.filter((q: any) => q.subjectId === session.subjectId);
        setQuestions(orderExamQuestionsForStudent(subQs, session.nis));
        setLoading(false);
        return;
      }
      const [latestSessionRes, latestExamRes] = await Promise.all([
        supabase.from('exam_sessions').select('*').eq('id', session.sessionId).maybeSingle(),
        supabase.from('exams').select('duration_minutes, exam_date, end_time').eq('id', session.examId).maybeSingle()
      ]);
      const latestSession = latestSessionRes.data;
      if (latestSessionRes.error || !latestSession || ['completed', 'locked'].includes(latestSession.status)) {
        localStorage.removeItem(`cbt_ans_${session.sessionId}`);
        onFinish();
        return;
      }
      const { data: studentCheck } = await supabase.from('students').select('class_id').eq('nis', session.nis).maybeSingle();
      const { data: subjectCheck } = await supabase.from('subjects').select('class_id').eq('id', session.subjectId).maybeSingle();
      if (studentCheck && subjectCheck?.class_id && studentCheck.class_id !== subjectCheck.class_id) {
        localStorage.removeItem(`cbt_ans_${session.sessionId}`);
        onFinish();
        return;
      }
      if (latestSession.started_at) {
        const dbStartedMs = new Date(latestSession.started_at).getTime();
        if (!isNaN(dbStartedMs)) {
          startedAtRef.current = dbStartedMs;
          setStartedAtMs(dbStartedMs);
          setFinishWaitLeft(Math.max(0, MIN_EXAM_DURATION_SECONDS - Math.floor((Date.now() - dbStartedMs) / 1000)));
        }
      }
      if (latestExamRes.data) {
        applyExamScheduleUpdate(latestExamRes.data.duration_minutes, latestExamRes.data.exam_date, latestExamRes.data.end_time, false);
      }
      setViolations(latestSession.violations || 0);
      const { data, error } = await supabase.from('student_questions').select('*').eq('subject_id', session.subjectId).order('order_num');
      if (!error && data) setQuestions(orderExamQuestionsForStudent(data, session.nis));

      const localAns = localStorage.getItem(`cbt_ans_${session.sessionId}`);
      const mergedAnswers = localAns ? { ...(latestSession.answers || {}), ...JSON.parse(localAns) } : (latestSession.answers || {});
      setAnswers(mergedAnswers);
      answersRef.current = mergedAnswers;
      if (localAns) hasUnsavedChangesRef.current = true;
      setLoading(false);
    };
    loadQuestions();
  }, [session, demoQuestions, onFinish, applyExamScheduleUpdate]);

  useEffect(() => {
    if (!supabase) {
      const currentExam = exams.find((e: any) => e.id === session.examId);
      if (currentExam) {
        applyExamScheduleUpdate(currentExam.duration_minutes, currentExam.date, currentExam.end_time, true);
      }
      return;
    }
    const examChannel = supabase
      .channel(`exam-time-ext-${session.examId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'exams', filter: `id=eq.${session.examId}` }, (payload) => {
        const updated = payload.new as any;
        if (updated) {
          applyExamScheduleUpdate(updated.duration_minutes, updated.exam_date, updated.end_time, true);
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(examChannel); };
  }, [session.examId, exams, applyExamScheduleUpdate]);

  useEffect(() => {
    const updateWait = () => setFinishWaitLeft(Math.max(0, MIN_EXAM_DURATION_SECONDS - Math.floor((Date.now() - startedAtMs) / 1000)));
    updateWait();
    const id = setInterval(updateWait, 1000);
    return () => clearInterval(id);
  }, [startedAtMs]);

  const syncToSupabase = useCallback(async (currentAnswers: Record<string, any>, currentViolations: number, statusOverride?: string, force = false) => {
    if (!supabase) { setSyncStatus('Tersimpan'); return; }
    if (!force && !statusOverride && !hasUnsavedChangesRef.current) return;
    if (isSyncingRef.current && !statusOverride) return;

    isSyncingRef.current = true;
    setSyncStatus('Menyimpan...');
    try {
      const payload: any = { answers: currentAnswers, violations: currentViolations, ...(statusOverride ? { status: statusOverride } : {}) };
      const { error } = await supabase.from('exam_sessions').update(payload).eq('id', session.sessionId);
      if (error) {
        setSyncStatus('Offline');
      } else {
        hasUnsavedChangesRef.current = false;
        setSyncStatus('Tersimpan');
      }
    } finally {
      isSyncingRef.current = false;
    }
  }, [session.sessionId]);

  const submitExam = useCallback(async (silent = false) => {
    setIsLocked(true);
    setSyncStatus('Menyimpan...');
    const finalAnswers = answersRef.current;

    let score = 0;
    if (supabase) {
      let submitted = false;
      let lastErrorMsg = '';
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const { data: qWithKeys } = await supabase
            .from('questions')
            .select('id, question_type, answer_key, weight')
            .eq('subject_id', session.subjectId);
          if (qWithKeys) {
            const objQs = qWithKeys.filter((q: any) => q.question_type !== 'essay');
            if (objQs.length > 0) {
              score = computeTotalSessionScore(objQs, finalAnswers);
            }
          }
          const { error: updateErr } = await supabase
            .from('exam_sessions')
            .update({ answers: finalAnswers, status: silent ? 'locked' : 'completed', score })
            .eq('id', session.sessionId);
          if (!updateErr) {
            submitted = true;
            break;
          }
          lastErrorMsg = updateErr.message;
        } catch (err: any) {
          lastErrorMsg = err?.message || 'Koneksi terputus';
        }
        if (attempt < 3) {
          await new Promise((res) => setTimeout(res, 1500 * attempt));
        }
      }

      if (!submitted) {
        setSyncStatus('Offline');
        setIsLocked(false);
        setAlertModal({
          title: 'Gagal Mengirim Jawaban ke Server',
          message: `Koneksi internet terputus saat mengirim hasil akhir (${lastErrorMsg}). Jawaban Anda masih aman tersimpan di perangkat ini. Periksa jaringan internet lalu klik "Selesai Ujian" kembali.`
        });
        return;
      }

      localStorage.removeItem(`cbt_ans_${session.sessionId}`);
      hasUnsavedChangesRef.current = false;
      setSyncStatus('Tersimpan');
    } else {
      localStorage.removeItem(`cbt_ans_${session.sessionId}`);
      const objQs = demoQuestions.filter((q: any) => q.subjectId === session.subjectId && q.question_type !== 'essay');
      if (objQs.length > 0) score = computeTotalSessionScore(objQs, finalAnswers);
    }

    if (!silent) setAlertModal({ title: 'Berhasil', message: 'Ujian Selesai. Seluruh jawaban Anda telah berhasil disinkronisasi ke server.', onClose: () => onFinish(score, finalAnswers) });
    else onFinish(score, finalAnswers);
  }, [onFinish, session.sessionId, session.subjectId, demoQuestions]);

  useEffect(() => {
    const handleViolation = () => {
      if (isLocked) return;
      setViolations((prev: number) => {
        const newV = prev + 1;
        violationsRef.current = newV;
        if (newV >= 3) {
          setIsLocked(true);
          syncToSupabase(answersRef.current, newV, 'locked', true);
          setAlertModal({ title: 'Ujian Terkunci', message: 'Ujian Anda dikunci karena terlalu banyak pelanggaran (pindah tab). Ujian diselesaikan.', onClose: () => submitExam(true) });
        } else {
          syncToSupabase(answersRef.current, newV, undefined, true);
          setAlertModal({ title: 'PELANGGARAN TERDETEKSI!', message: `Dilarang berpindah tab/aplikasi! Ini peringatan ke ${newV} dari 3.` });
        }
        return newV;
      });
    };
    const onVis = () => { if (document.hidden) handleViolation(); };
    const preventCopy = (e: any) => e.preventDefault();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', handleViolation);
    document.addEventListener('contextmenu', preventCopy);
    document.addEventListener('copy', preventCopy);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', handleViolation);
      document.removeEventListener('contextmenu', preventCopy);
      document.removeEventListener('copy', preventCopy);
    };
  }, [isLocked, syncToSupabase, submitExam]);

  useEffect(() => {
    const remaining = Math.max(0, Math.floor((endTimeMs - Date.now()) / 1000));
    setTimeLeft(remaining);
    if (remaining <= 0) { submitExam(); return; }
    const timerId = setInterval(() => {
      const nextRem = Math.max(0, Math.floor((endTimeMs - Date.now()) / 1000));
      setTimeLeft(nextRem);
      if (nextRem <= 0) {
        clearInterval(timerId);
        submitExam();
      }
    }, 1000);
    return () => clearInterval(timerId);
  }, [endTimeMs, submitExam]);

  useEffect(() => {
    const jitteredIntervalMs = AUTOSAVE_BASE_MS + Math.floor(Math.random() * 5000);
    const id = setInterval(() => {
      if (!isLocked && hasUnsavedChangesRef.current) {
        localStorage.setItem(`cbt_ans_${session.sessionId}`, JSON.stringify(answersRef.current));
        syncToSupabase(answersRef.current, violationsRef.current);
      }
    }, jitteredIntervalMs);
    return () => clearInterval(id);
  }, [isLocked, session.sessionId, syncToSupabase]);

  const handleAnswerChange = (qId: string, value: any) => {
    if (isLocked) return;
    setAnswers((prev) => {
      const next = { ...prev, [qId]: value };
      answersRef.current = next;
      hasUnsavedChangesRef.current = true;
      try { localStorage.setItem(`cbt_ans_${session.sessionId}`, JSON.stringify(next)); } catch {}
      setSyncStatus('Offline');
      return next;
    });
  };

  const formatTime = (sec: number) => `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const formatShortWait = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const canFinishNow = finishWaitLeft <= 0;

  if (loading) return <div className="min-h-screen flex items-center justify-center font-bold text-slate-600 text-lg">Menyiapkan Soal dari Server...</div>;
  if (!questions.length) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <p className="font-bold text-slate-600 mb-4 text-lg">Belum ada soal untuk mata pelajaran ini.</p>
        <button onClick={() => onFinish()} className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl font-bold shadow-md">Kembali ke Login</button>
      </div>
    );
  }

  const currentQ = questions[currentIndex];

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 select-none">
      <header className="bg-white shadow-sm px-6 py-4 flex justify-between items-center z-10 sticky top-0 border-b border-slate-200/80">
        <div>
          <h1 className="font-extrabold text-lg text-slate-800">{session.examTitle}</h1>
          <p className="text-xs font-medium text-slate-500">{session.subjectName} • {session.name} ({session.nis})</p>
        </div>
        <div className="flex items-center space-x-3 md:space-x-4">
          <div className={`flex items-center font-mono text-lg font-extrabold px-4 py-1.5 rounded-xl border ${timeLeft < 300 ? 'bg-red-50 text-red-600 border-red-200 animate-pulse' : 'bg-indigo-50 text-indigo-700 border-indigo-100'}`}>
            <Clock size={18} className="mr-2" /> {formatTime(timeLeft)}
          </div>
          <button onClick={() => syncToSupabase(answers, violations, undefined, true)} title="Klik untuk sinkronisasi manual" className={`hidden md:flex text-xs px-3 py-1.5 rounded-full items-center font-bold cursor-pointer ${syncStatus === 'Tersimpan' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
            <Save size={14} className="mr-1.5" /> {syncStatus}
          </button>
          <div className={`hidden sm:flex text-xs px-3 py-1.5 rounded-full border font-bold ${violations > 0 ? 'border-red-400 text-red-600 bg-red-50' : 'border-slate-200 text-slate-500 bg-slate-50'}`}>
            Pelanggaran: {violations}/3
          </div>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden flex-col md:flex-row">
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          {isLocked ? (
            <div className="bg-white p-8 rounded-3xl border border-red-100 text-center text-red-600 max-w-lg mx-auto shadow-xl mt-10">
              <XCircle className="mx-auto mb-4 text-red-500" size={56} />
              <h2 className="text-2xl font-extrabold mb-2">Ujian Terkunci</h2>
              <p className="font-medium text-slate-600">Akses ditutup. Batas pelanggaran tercapai atau ujian telah selesai disubmit.</p>
            </div>
          ) : (
            <div className="bg-white rounded-3xl shadow-md p-6 md:p-10 max-w-4xl mx-auto border border-slate-200/60">
              <div className="mb-6 flex items-center justify-between border-b border-slate-100 pb-5">
                <span className="font-extrabold text-lg bg-indigo-100 text-indigo-800 px-4 py-1.5 rounded-xl">Soal No. {currentIndex + 1}</span>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-100 px-3 py-1.5 rounded-lg">{getQuestionTypeLabel(currentQ.question_type)}</span>
              </div>

              <div className="prose max-w-none mb-8">
                <div className="whitespace-pre-wrap text-xl font-medium leading-loose text-slate-800 [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-xl [&_img]:my-3 [&_img]:border [&_img]:border-slate-200 [&_sup]:text-sm [&_sub]:text-sm [&_u]:underline [&_u]:underline-offset-[6px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(currentQ.question_text) }} />
              </div>

              <div className="mt-4">
                {(currentQ.question_type === 'multiple_choice' || currentQ.question_type === 'complex_multiple_choice') && (
                  <div className="space-y-3">
                    {currentQ.question_type === 'complex_multiple_choice' && (
                      <p className="text-xs font-bold text-indigo-600 uppercase tracking-wide mb-2">Pilih satu atau lebih jawaban yang benar:</p>
                    )}
                    {(currentQ.payload?.options || []).map((opt: string, i: number) => {
                      const isComplex = currentQ.question_type === 'complex_multiple_choice';
                      const selectedList: string[] = Array.isArray(answers[currentQ.id]) ? answers[currentQ.id] : [];
                      const isChecked = isComplex ? selectedList.includes(opt) : answers[currentQ.id] === opt;
                      return (
                        <label key={i} className={`flex items-start p-4 border-2 rounded-2xl cursor-pointer transition-all ${isChecked ? 'bg-indigo-50 border-indigo-500 shadow-sm' : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300'}`}>
                          <input
                            type={isComplex ? 'checkbox' : 'radio'}
                            name={`q_${currentQ.id}`}
                            checked={isChecked}
                            onChange={() => handleAnswerChange(currentQ.id, isComplex ? (isChecked ? selectedList.filter((x) => x !== opt) : [...selectedList, opt]) : opt)}
                            className={`w-5 h-5 mt-1 text-indigo-600 focus:ring-indigo-500 shrink-0 ${isComplex ? 'rounded' : ''}`}
                          />
                          <span className="ml-4 text-slate-700 font-medium text-lg leading-relaxed [&_img]:max-w-xs [&_img]:max-h-48 [&_img]:rounded-xl [&_img]:mt-2 [&_img]:border [&_img]:border-slate-200 [&_sup]:text-xs [&_sub]:text-xs [&_u]:underline [&_u]:underline-offset-[6px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(opt) }} />
                        </label>
                      );
                    })}
                  </div>
                )}

                {currentQ.question_type === 'matching' && (() => {
                  const { leftItems, rightItems: rawRightItems } = extractMatchingItems(currentQ.payload);
                  const shuffledRightItems = shuffleArraySeeded(rawRightItems, `${session.nis}_${currentQ.id}`);
                  const currentMap: Record<string, string> = typeof answers[currentQ.id] === 'object' && answers[currentQ.id] !== null ? answers[currentQ.id] : {};

                  return (
                    <div className="space-y-4">
                      <p className="text-xs font-bold text-indigo-600 uppercase tracking-wide mb-2">Pasangkan setiap pernyataan di sebelah kiri dengan jawaban yang sesuai di sebelah kanan:</p>
                      {leftItems.map((leftText: string, idx: number) => {
                        const selectedRightRaw = currentMap[leftText] || '';
                        const hasRich = Boolean(extractOptionParts(selectedRightRaw).image) || /<(sup|sub|u)>|\^\(/.test(selectedRightRaw);
                        return (
                          <div key={idx} className="flex flex-col sm:flex-row sm:items-start gap-3 p-4 border-2 border-slate-200 rounded-2xl bg-slate-50/50">
                            <div className="flex-1 font-semibold text-slate-800 text-base flex items-start gap-2">
                              <span className="inline-block w-6 text-indigo-600 font-extrabold shrink-0">{idx + 1}.</span>
                              <div className="flex-1 leading-relaxed [&_img]:max-w-xs [&_img]:max-h-44 [&_img]:rounded-xl [&_img]:mt-2 [&_img]:border [&_img]:border-slate-200 [&_sup]:text-xs [&_sub]:text-xs [&_u]:underline [&_u]:underline-offset-[6px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(leftText) }} />
                            </div>
                            <div className="sm:w-1/2 space-y-2">
                              <select className="w-full p-3 bg-white border-2 border-slate-200 rounded-xl font-medium text-slate-700 focus:border-indigo-500 outline-none transition" value={selectedRightRaw} onChange={(e) => handleAnswerChange(currentQ.id, { ...currentMap, [leftText]: e.target.value })}>
                                <option value="">-- Pilih Pasangan --</option>
                                {shuffledRightItems.map((rightText: string, rIdx: number) => (
                                  <option key={rIdx} value={rightText}>{stripHtmlForPlainText(rightText) || `Pilihan ${rIdx + 1}`}</option>
                                ))}
                              </select>
                              {selectedRightRaw && hasRich && (
                                <div className="p-2.5 bg-white border border-indigo-100 rounded-xl text-sm font-semibold text-slate-800 leading-relaxed [&_img]:max-w-[200px] [&_img]:max-h-36 [&_img]:rounded-lg [&_img]:mt-1.5 [&_img]:border [&_img]:border-slate-200 [&_sup]:text-xs [&_sub]:text-xs [&_u]:underline [&_u]:underline-offset-[6px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(selectedRightRaw) }} />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {currentQ.question_type === 'short_answer' && (() => {
                  const val = answers[currentQ.id] || '';
                  return (
                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-indigo-600 uppercase tracking-wide mb-2">Ketikkan jawaban singkat Anda:</label>
                      <input type="text" placeholder="Tuliskan jawaban singkat di sini (contoh pangkat pecahan: 2^(1/2))..." autoComplete="off" spellCheck="false" className="w-full p-4 border-2 border-slate-200 rounded-2xl focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 text-lg font-medium outline-none transition shadow-sm" value={val} onChange={(e) => handleAnswerChange(currentQ.id, e.target.value)} />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-500 mr-1">Bantuan Pangkat & Simbol:</span>
                        <button type="button" onClick={() => handleAnswerChange(currentQ.id, `${val}^(1/2)`)} className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 text-slate-700 rounded-lg text-xs font-extrabold border border-slate-200 transition">x<sup>a/b</sup> Pangkat Pecahan</button>
                        {['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '°'].map((sym) => (
                          <button key={sym} type="button" onClick={() => handleAnswerChange(currentQ.id, `${val}${sym}`)} className="min-w-[30px] h-7 px-2 bg-white hover:bg-indigo-600 hover:text-white text-slate-700 border border-slate-200 rounded-lg font-bold text-xs transition">{sym}</button>
                        ))}
                      </div>
                      {/<(sup|sub|u)>|\^\(/.test(val) && (
                        <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl">
                          <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-wider block mb-0.5">Pratinjau Jawaban Anda:</span>
                          <div className="text-base font-bold text-slate-800 [&_sup]:text-xs [&_sub]:text-xs [&_u]:underline [&_u]:underline-offset-[6px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(val) }} />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {currentQ.question_type === 'essay' && (
                  <textarea placeholder="Tuliskan uraian jawaban Anda..." rows={8} autoComplete="off" spellCheck="false" className="w-full p-5 border-2 border-slate-200 rounded-2xl focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 text-lg font-medium outline-none transition shadow-sm resize-y" value={answers[currentQ.id] || ''} onChange={(e) => handleAnswerChange(currentQ.id, e.target.value)} />
                )}
              </div>

              <div className="mt-12 flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-slate-100">
                <button
                  onClick={() => {
                    if (hasUnsavedChangesRef.current) syncToSupabase(answers, violations);
                    setCurrentIndex(Math.max(0, currentIndex - 1));
                  }}
                  disabled={currentIndex === 0}
                  className="px-6 py-3 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 font-bold transition disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                {currentIndex === questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => canFinishNow ? setConfirmModal(true) : setAlertModal({ title: 'Tombol Selesai Belum Aktif', message: `Siswa hanya dapat mengakhiri ujian minimal 30 menit setelah login. Silakan periksa kembali jawaban Anda (tersisa ${formatShortWait(finishWaitLeft)} lagi).` })}
                    disabled={!canFinishNow}
                    className={`px-8 py-3 rounded-xl font-bold transition flex items-center gap-2 ${canFinishNow ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200 cursor-pointer' : 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'}`}
                  >
                    {!canFinishNow && <LockIcon size={16} />}
                    <span>{canFinishNow ? 'Selesai Ujian' : `Selesai Ujian (${formatShortWait(finishWaitLeft)})`}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (hasUnsavedChangesRef.current) syncToSupabase(answers, violations);
                      setCurrentIndex(Math.min(questions.length - 1, currentIndex + 1));
                    }}
                    className="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-lg shadow-indigo-200 transition"
                  >
                    Selanjutnya
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="w-full md:w-80 bg-white border-t md:border-l border-slate-200 p-6 flex flex-col shrink-0 h-64 md:h-auto shadow-sm z-10">
          <div className="font-extrabold text-slate-800 mb-5 flex items-center text-lg"><LayoutGrid size={20} className="mr-2 text-indigo-600" /> Navigasi Soal</div>
          <div className="flex-1 overflow-y-auto pr-2 pb-4">
            <div className="grid grid-cols-5 md:grid-cols-4 gap-3">
              {questions.map((q, i) => {
                const isAns = isQuestionAnswered(q, answers[q.id]);
                const isAct = i === currentIndex;
                return (
                  <button key={q.id} onClick={() => setCurrentIndex(i)} className={`h-12 rounded-xl font-bold text-base transition-all border-2 ${isAct ? 'ring-4 ring-indigo-100 border-indigo-500 scale-110 z-10' : ''} ${isAns ? 'bg-indigo-600 text-white border-indigo-600' : !isAct ? 'bg-white text-slate-500 border-slate-200 hover:border-slate-300' : 'bg-white text-slate-800 border-indigo-500'}`}>
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
          {!canFinishNow && !isLocked && (
            <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-amber-700 bg-amber-50 border border-amber-200/80 rounded-xl p-3 font-semibold flex items-center gap-2">
              <Clock size={16} className="shrink-0 text-amber-600" />
              <span>Tombol Selesai aktif dalam <strong className="font-mono">{formatShortWait(finishWaitLeft)}</strong> (minimal 30 menit setelah login).</span>
            </div>
          )}
        </div>
      </main>

      <Modal title="Konfirmasi Selesai Ujian" isOpen={confirmModal} onClose={() => setConfirmModal(false)}>
        <p className="mb-6 text-slate-700 font-medium leading-relaxed">Apakah Anda yakin ingin mengakhiri ujian sekarang? Anda tidak akan bisa mengubah jawaban lagi setelah ini.</p>
        <div className="flex gap-3 justify-end">
          <button onClick={() => setConfirmModal(false)} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition">Batal</button>
          <button onClick={() => { setConfirmModal(false); submitExam(); }} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-md transition">Ya, Akhiri Ujian</button>
        </div>
      </Modal>

      <Modal title={alertModal?.title || 'Informasi'} isOpen={!!alertModal} onClose={() => { const cb = alertModal?.onClose; setAlertModal(null); if (cb) cb(); }}>
        <p className="mb-6 text-slate-700 font-medium leading-relaxed">{alertModal?.message}</p>
        <div className="flex justify-end"><button onClick={() => { const cb = alertModal?.onClose; setAlertModal(null); if (cb) cb(); }} className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition">Tutup</button></div>
      </Modal>
    </div>
  );
}

// ==========================================
// 6. REUSABLE MODAL COMPONENT
// ==========================================
function Modal({ title, isOpen, onClose, children, maxWidth = 'max-w-lg' }: any) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className={`bg-white rounded-3xl shadow-2xl w-full ${maxWidth} overflow-hidden transform transition-all animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col`}>
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
          <h3 className="font-extrabold text-lg text-slate-800">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition p-1 hover:bg-slate-200/50 rounded-full"><XCircle size={22} /></button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ==========================================
// 7. ADMIN & TEACHER DASHBOARD
// ==========================================
function AdminDashboard({ currentUser, teachers, setTeachers, classes, setClasses, students, setStudents, subjects, setSubjects, exams, setExams, questions, setQuestions, examSessions, setExamSessions, onRefresh, onBack }: any) {
  const [activeTab, setActiveTab] = useState<'exams' | 'questions' | 'students' | 'classes' | 'teachers' | 'monitoring' | 'koreksi' | 'rekap'>(() =>
    (typeof window !== 'undefined' && (localStorage.getItem('cbt_admin_tab_v1') as any)) || 'monitoring'
  );
  const [saving, setSaving] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sorting states untuk menu Jadwal & Ujian serta Live Monitoring
  const [examSortBy, setExamSortBy] = useState<'status' | 'active_today' | 'upcoming' | 'completed'>('status');
  const [monitoringSortBy, setMonitoringSortBy] = useState<'default' | 'date_asc' | 'date_desc' | 'time_asc' | 'time_desc' | 'class_asc' | 'class_desc'>('default');
  const [monitoringStatusFilter, setMonitoringStatusFilter] = useState<'active' | 'all' | 'completed'>('all');

  useEffect(() => {
    if (currentUser?.role === 'teacher' && ['teachers', 'classes', 'students'].includes(activeTab)) { setActiveTab('monitoring'); return; }
    try { localStorage.setItem('cbt_admin_tab_v1', activeTab); } catch {}
  }, [activeTab, currentUser?.role]);

  // Modal & Form States
  const [modals, setModals] = useState({ teacher: false, class: false, student: false, subject: false, exam: false, addTime: false, question: false, weight: false, printCard: false });
  const toggleModal = (key: keyof typeof modals, open: boolean) => setModals((p) => ({ ...p, [key]: open }));

  const [classForm, setClassForm] = useState({ id: '', name: '' });
  const [studentForm, setStudentForm] = useState({ oldNis: '', nis: '', name: '', classId: '' });
  const [cardPrintForm, setCardPrintForm] = useState({
    examTitle: 'SUMATIF AKHIR SEMESTER BERBASIS ANDROID (CBA)',
    academicYear: '2026/2027',
    room: 'KELAS',
    session: 'Sesi 1',
    targetStudents: [] as StudentItem[]
  });
  const [subjectForm, setSubjectForm] = useState({ id: '', code: '', name: '', grade: '', class_id: '' });
  const [teacherForm, setTeacherForm] = useState({ id: '', username: '', password: '', name: '', subjectIds: [] as string[] });
  const [examForm, setExamForm] = useState({ id: '', title: '', subjectId: '', token: '', duration: 90, date: '', start_time: '', end_time: '' });
  const [addTimeForm, setAddTimeForm] = useState({ examId: '', extraMinutes: 15, extendEndTime: true, reason: '' });

  const defaultQuestionForm = {
    id: '', question_type: 'multiple_choice' as QuestionType, question_text: '', question_images: [] as string[],
    options: ['', '', '', '', ''], option_images: ['', '', '', '', ''], correct: '', correctMultiple: [] as string[],
    pairs: Array.from({ length: 3 }, () => ({ left: '', leftImage: '', right: '', rightImage: '' })),
    shortAnswer: '', shortAnswerImage: '',
    weight: 1
  };
  const [questionForm, setQuestionForm] = useState(defaultQuestionForm);

  // State untuk pengaturan persentase total bobot per tipe soal pada mata pelajaran aktif
  const [typeWeightsForm, setTypeWeightsForm] = useState<Record<QuestionType, string>>({
    multiple_choice: '20',
    complex_multiple_choice: '20',
    matching: '20',
    short_answer: '20',
    essay: '20'
  });

  // Rich Editor Refs & States
  const questionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastFocusedFieldRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const [showMathPalette, setShowMathPalette] = useState(false);
  const [activeMathGroupIdx, setActiveMathGroupIdx] = useState(0);
  const [showImageUrlInput, setShowImageUrlInput] = useState(false);
  const [imageUrlDraft, setImageUrlDraft] = useState('');
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  // Filters & Selections
  const visibleSubjects = currentUser.role === 'teacher' ? subjects.filter((s: any) => currentUser.subjectIds.includes(s.id)) : subjects;
  const visibleSubjectIds = visibleSubjects.map((s: any) => s.id);
  const visibleExams = currentUser.role === 'teacher' ? exams.filter((e: any) => visibleSubjectIds.includes(e.subjectId)) : exams;
  const visibleExamIds = visibleExams.map((e: any) => e.id);

  // Helper sorting untuk Jadwal & Ujian dan Live Monitoring
  const getExamClassName = (ex: any) => {
    const sub = subjects.find((s: any) => s.id === ex?.subjectId);
    const cls = classes.find((c: any) => c.id === sub?.class_id);
    return cls?.name || 'Umum';
  };

  const getExamScheduleBucket = (ex: any): 'active_today' | 'upcoming' | 'completed' => {
    const now = new Date();
    const curDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const curTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const endStr = ex.end_time?.substring(0, 5) || '';

    if (!ex.date) return 'active_today';
    if (ex.date === curDate) {
      if (endStr && curTime > endStr) return 'completed';
      return 'active_today';
    }
    if (curDate < ex.date) return 'upcoming';
    return 'completed';
  };

  const sortExamsList = (list: any[], sortMode: 'status' | 'active_today' | 'upcoming' | 'completed') => {
    const statusPriority: Record<'active_today' | 'upcoming' | 'completed', number> = {
      active_today: 0,
      upcoming: 1,
      completed: 2
    };

    const filtered = sortMode === 'status'
      ? list
      : list.filter((ex) => getExamScheduleBucket(ex) === sortMode);

    return [...filtered].sort((a, b) => {
      const bucketA = getExamScheduleBucket(a);
      const bucketB = getExamScheduleBucket(b);
      if (statusPriority[bucketA] !== statusPriority[bucketB]) {
        return statusPriority[bucketA] - statusPriority[bucketB];
      }
      const dateCmp = (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31');
      if (dateCmp !== 0) {
        return bucketA === 'completed' ? -dateCmp : dateCmp;
      }
      const timeCmp = (a.start_time?.substring(0, 5) || '99:99').localeCompare(b.start_time?.substring(0, 5) || '99:99');
      if (timeCmp !== 0) {
        return bucketA === 'completed' ? -timeCmp : timeCmp;
      }
      return getExamClassName(a).localeCompare(getExamClassName(b), 'id', { numeric: true });
    });
  };

  const sortSessionsList = (list: any[], sortMode: string) => {
    if (sortMode === 'default') return list;
    return [...list].sort((a, b) => {
      const exA = exams.find((e: any) => e.id === a.examId);
      const exB = exams.find((e: any) => e.id === b.examId);
      if (sortMode === 'date_asc' || sortMode === 'date_desc') {
        const da = exA?.date || '9999-12-31';
        const db = exB?.date || '9999-12-31';
        const cmp = da.localeCompare(db) || (exA?.start_time || '').localeCompare(exB?.start_time || '') || a.name.localeCompare(b.name);
        return sortMode === 'date_asc' ? cmp : -cmp;
      }
      if (sortMode === 'time_asc' || sortMode === 'time_desc') {
        const ta = exA?.start_time?.substring(0, 5) || '99:99';
        const tb = exB?.start_time?.substring(0, 5) || '99:99';
        const cmp = ta.localeCompare(tb) || (exA?.date || '').localeCompare(exB?.date || '') || a.name.localeCompare(b.name);
        return sortMode === 'time_asc' ? cmp : -cmp;
      }
      if (sortMode === 'class_asc' || sortMode === 'class_desc') {
        const ca = a.className || 'Umum';
        const cb = b.className || 'Umum';
        const cmp = ca.localeCompare(cb, 'id', { numeric: true }) || a.name.localeCompare(b.name);
        return sortMode === 'class_asc' ? cmp : -cmp;
      }
      return 0;
    });
  };

  const [selectedBankClassId, setSelectedBankClassId] = useState(() => (classes.length > 0 ? classes[0].id : 'UMUM'));
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedClassFilter, setSelectedClassFilter] = useState('ALL');
  const [selectedRekapClassId, setSelectedRekapClassId] = useState(() => (classes.length > 0 ? classes[0].id : 'ALL'));
  const [selectedKoreksiExamId, setSelectedKoreksiExamId] = useState(() => (visibleExams.length > 0 ? visibleExams[0].id : ''));
  const [selectedKoreksiClassFilter, setSelectedKoreksiClassFilter] = useState('ALL');
  const [selectedKoreksiStatusFilter, setSelectedKoreksiStatusFilter] = useState<'ALL' | 'GRADED' | 'UNGRADED'>('ALL');
  const [gradingSession, setGradingSession] = useState<ExamSessionItem | null>(null);
  const [essayScoreInputs, setEssayScoreInputs] = useState<Record<string, string>>({});
  const [adminAlert, setAdminAlert] = useState<string | null>(null);
  const [adminConfirm, setAdminConfirm] = useState<{ message: string; action: () => Promise<void> | void } | null>(null);

  useEffect(() => {
    if (classes.length > 0) {
      const hasUncategorized = visibleSubjects.some((s: any) => !s.class_id);
      if (!classes.some((c: any) => c.id === selectedBankClassId) && !(selectedBankClassId === 'UMUM' && hasUncategorized)) {
        setSelectedBankClassId(classes[0].id);
        setSelectedSubjectId(null);
      }
      if (selectedRekapClassId !== 'ALL' && !classes.some((c: any) => c.id === selectedRekapClassId)) setSelectedRekapClassId(classes[0].id);
    } else {
      setSelectedBankClassId('UMUM');
      setSelectedRekapClassId('ALL');
    }
  }, [classes, selectedBankClassId, selectedRekapClassId, visibleSubjects]);

  useEffect(() => {
    if (visibleExams.length > 0 && !visibleExams.some((ex: any) => ex.id === selectedKoreksiExamId)) setSelectedKoreksiExamId(visibleExams[0].id);
  }, [visibleExams, selectedKoreksiExamId]);

  const filteredBankSubjects = selectedBankClassId === 'UMUM' ? visibleSubjects.filter((s: any) => !s.class_id) : visibleSubjects.filter((s: any) => s.class_id === selectedBankClassId);
  const activeSubject = visibleSubjects.find((s: any) => s.id === selectedSubjectId) || null;
  const activeClassObj = classes.find((c: any) => c.id === selectedBankClassId) || null;
  const filteredQuestions = questions.filter((q: any) => q.subjectId === selectedSubjectId);

  const getSubjectDefaultWeightForType = (subId: string | null, qType: QuestionType): number => {
    if (!subId) return getDefaultWeightForType(qType);
    const existingOfType = questions.find((q: any) => q.subjectId === subId && q.question_type === qType);
    return existingOfType ? getQuestionWeightValue(existingOfType) : getDefaultWeightForType(qType);
  };

  // Unified Image Attachment Handler
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, onSuccess: (url: string) => void, maxWidth = 480, quality = 0.8) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImage(true);
    try {
      onSuccess(await compressImageToDataUrl(file, maxWidth, quality));
    } catch (err: any) {
      setAdminAlert(err?.message || 'Gagal memproses gambar.');
    } finally {
      setIsProcessingImage(false);
      e.target.value = '';
    }
  };

  // Unified Option Update Helper (keeps correct answer synced)
  const updateOptionField = (idx: number, newText: string, newImg: string) => {
    setQuestionForm((prev) => {
      const oldFull = buildOptionHtml(prev.options[idx] || '', prev.option_images[idx] || '');
      const nextOptions = [...prev.options]; nextOptions[idx] = newText;
      const nextImages = [...prev.option_images]; nextImages[idx] = newImg;
      const newFull = buildOptionHtml(newText, newImg);
      return {
        ...prev,
        options: nextOptions,
        option_images: nextImages,
        correct: prev.correct === oldFull ? newFull : prev.correct,
        correctMultiple: prev.correctMultiple.map((c) => (c === oldFull ? newFull : c)).filter(Boolean)
      };
    });
  };

  // Unified Active Field Text Insertion (Symbols & Sup/Sub/Underline Tags)
  const modifyActiveField = (transform: (val: string, start: number, end: number) => { nextVal: string; cursorStart: number; cursorEnd?: number }) => {
    const target = lastFocusedFieldRef.current || questionTextareaRef.current;
    if (!target) {
      const { nextVal } = transform(questionForm.question_text, questionForm.question_text.length, questionForm.question_text.length);
      setQuestionForm((p) => ({ ...p, question_text: nextVal }));
      return;
    }
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;
    const { nextVal, cursorStart, cursorEnd } = transform(target.value, start, end);
    const fieldName = target.dataset.field || 'question_text';

    if (fieldName === 'question_text') setQuestionForm((p) => ({ ...p, question_text: nextVal }));
    else if (fieldName.startsWith('option_')) {
      const idx = Number(fieldName.replace('option_', ''));
      updateOptionField(idx, nextVal, questionForm.option_images[idx] || '');
    } else if (fieldName === 'shortAnswer') setQuestionForm((p) => ({ ...p, shortAnswer: nextVal }));
    else if (fieldName.startsWith('pair_left_') || fieldName.startsWith('pair_right_')) {
      const isLeft = fieldName.startsWith('pair_left_');
      const idx = Number(fieldName.replace(isLeft ? 'pair_left_' : 'pair_right_', ''));
      setQuestionForm((p) => {
        const updated = [...p.pairs];
        updated[idx] = { ...updated[idx], [isLeft ? 'left' : 'right']: nextVal };
        return { ...p, pairs: updated };
      });
    }

    requestAnimationFrame(() => {
      target.focus();
      target.setSelectionRange(cursorStart, cursorEnd ?? cursorStart);
    });
  };

  const handleWrapTag = (tag: 'sup' | 'sub' | 'u', isFrac = false) =>
    modifyActiveField((val, start, end) => {
      const sel = val.substring(start, end);
      const inner = sel || (isFrac ? '1/2' : '');
      const nextVal = `${val.substring(0, start)}<${tag}>${inner}</${tag}>${val.substring(end)}`;
      const offset = start + tag.length + 2;
      return sel ? { nextVal, cursorStart: offset + sel.length + tag.length + 3 } : isFrac ? { nextVal, cursorStart: offset, cursorEnd: offset + 3 } : { nextVal, cursorStart: offset };
    });

  const handleInsertSymbol = (sym: string) =>
    modifyActiveField((val, start, end) => ({ nextVal: `${val.substring(0, start)}${sym}${val.substring(end)}`, cursorStart: start + sym.length }));

  // Excel & Word Imports
  const handleImportExcelSiswa = (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt: any) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'binary' });
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        setSaving(true);
        const payloads = data.map((row: any) => {
          const cls = classes.find((c: any) => c.name === (row['Kode Kelas'] || row['Kelas']));
          return { nis: String(row['NIS'] || ''), name: row['Nama Lengkap'] || row['Nama'] || '', class_id: cls?.id || null };
        }).filter((p: any) => p.nis && p.name);

        if (payloads.length) {
          if (supabase) {
            const { error } = await supabase.from('students').upsert(payloads, { onConflict: 'nis' });
            if (error) throw error;
            onRefresh();
          } else {
            const mapped = payloads.map((p: any) => ({
              nis: p.nis,
              name: p.name,
              classId: p.class_id || '',
              className: classes.find((c: any) => c.id === p.class_id)?.name || 'Umum'
            }));
            setStudents((prev: StudentItem[]) => [...prev.filter((s) => !mapped.some((m: any) => m.nis === s.nis)), ...mapped]);
          }
          setAdminAlert(`Berhasil import ${payloads.length} data siswa dari Excel.`);
        } else setAdminAlert('Format Excel tidak sesuai atau data kosong. Pastikan ada kolom "NIS" dan "Nama Lengkap".');
      } catch (err: any) { setAdminAlert('Gagal memproses Excel: ' + err.message); } finally { setSaving(false); e.target.value = ''; }
    };
    reader.readAsBinaryString(file);
  };

  const handleImportWordSoal = async (e: any) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSubjectId) return;
    setSaving(true);
    try {
      const { value: rawHtml } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      const newOrder = questions.filter((q: any) => q.subjectId === selectedSubjectId).length + 1;
      const newWeight = getSubjectDefaultWeightForType(selectedSubjectId, 'essay');
      if (supabase) {
        const { error } = await supabase.from('questions').insert({
          subject_id: selectedSubjectId, question_type: 'essay', question_text: rawHtml, payload: {}, answer_key: {},
          weight: newWeight,
          order_num: newOrder
        });
        if (error) throw error;
        onRefresh();
      } else {
        setQuestions((prev: QuestionItem[]) => [...prev, { id: `q-${Date.now()}`, subjectId: selectedSubjectId, question_type: 'essay', question_text: rawHtml, payload: {}, answer_key: {}, weight: newWeight, order_num: newOrder }]);
      }
      setAdminAlert('File Word berhasil diimpor sebagai teks soal (Esai). Layout Word, teks Arab, dan simbol berhasil dipertahankan. Silakan edit soal jika ingin diubah menjadi Pilihan Ganda.');
    } catch (err: any) { setAdminAlert('Gagal membaca file Word: ' + err.message); } finally { setSaving(false); e.target.value = ''; }
  };

  // CRUD Operations
  const saveClass = async (e: any) => {
    e.preventDefault();
    setSaving(true);
    if (!supabase) {
      if (classForm.id) {
        setClasses(classes.map((c: any) => (c.id === classForm.id ? { ...c, name: classForm.name } : c)));
        setStudents(students.map((s: any) => (s.classId === classForm.id ? { ...s, className: classForm.name } : s)));
      } else {
        const newId = `cls-${Date.now()}`;
        setClasses([...classes, { id: newId, name: classForm.name }]);
        setSelectedBankClassId(newId);
      }
      setSaving(false); toggleModal('class', false);
      return;
    }
    if (classForm.id) {
      const { error } = await supabase.from('classes').update({ name: classForm.name }).eq('id', classForm.id);
      if (error) setAdminAlert(error.message);
      else {
        setClasses(classes.map((c: any) => (c.id === classForm.id ? { ...c, name: classForm.name } : c)));
        setStudents(students.map((s: any) => (s.classId === classForm.id ? { ...s, className: classForm.name } : s)));
      }
    } else {
      const { data, error } = await supabase.from('classes').insert({ name: classForm.name }).select().single();
      if (error) setAdminAlert(error.message);
      else if (data) { setClasses([...classes, data]); setSelectedBankClassId(data.id); }
    }
    setSaving(false); toggleModal('class', false);
  };

  const saveStudent = async (e: any) => {
    e.preventDefault();
    setSaving(true);
    const c = classes.find((x: any) => x.id === studentForm.classId);
    const payload = { nis: studentForm.nis.trim(), name: studentForm.name.trim(), class_id: studentForm.classId || null };
    if (!supabase) {
      if (studentForm.oldNis) {
        setStudents(students.map((s: any) => s.nis === studentForm.oldNis ? { nis: payload.nis, name: payload.name, classId: studentForm.classId, className: c?.name || 'Umum' } : s));
      } else {
        setStudents([...students, { nis: payload.nis, name: payload.name, classId: studentForm.classId, className: c?.name || 'Umum' }]);
      }
      setSaving(false); toggleModal('student', false);
      return;
    }
    if (studentForm.oldNis) {
      const { error } = await supabase.from('students').update(payload).eq('nis', studentForm.oldNis);
      if (error) setAdminAlert(error.message);
      else setStudents(students.map((s: any) => s.nis === studentForm.oldNis ? { nis: payload.nis, name: payload.name, classId: studentForm.classId, className: c?.name || 'Umum' } : s));
    } else {
      const { error } = await supabase.from('students').insert(payload);
      if (error) setAdminAlert(error.message);
      else setStudents([...students, { nis: payload.nis, name: payload.name, classId: studentForm.classId, className: c?.name || 'Umum' }]);
    }
    setSaving(false); toggleModal('student', false);
  };

  const openPrintCardModal = (targetList: StudentItem[]) => {
    if (!targetList.length) {
      setAdminAlert('Tidak ada data siswa yang dipilih untuk dicetak kartunya.');
      return;
    }
    setCardPrintForm((prev) => ({
      ...prev,
      targetStudents: targetList
    }));
    toggleModal('printCard', true);
  };

  const handleConfirmPrintCards = (e: React.FormEvent) => {
    e.preventDefault();
    printParticipantCardsWindow(
      cardPrintForm.targetStudents,
      cardPrintForm.examTitle,
      cardPrintForm.academicYear,
      cardPrintForm.room,
      cardPrintForm.session
    );
    toggleModal('printCard', false);
  };

  const saveTeacher = async (e: any) => {
    e.preventDefault();
    setSaving(true);
    const payload = { username: teacherForm.username.trim(), password: teacherForm.password, name: teacherForm.name.trim(), subject_ids: teacherForm.subjectIds };
    if (!supabase) {
      if (teacherForm.id) setTeachers(teachers.map((t: any) => (t.id === teacherForm.id ? { ...t, ...teacherForm } : t)));
      else setTeachers([...teachers, { id: `tch-${Date.now()}`, username: teacherForm.username.trim(), password: teacherForm.password, name: teacherForm.name.trim(), subjectIds: teacherForm.subjectIds }]);
      setSaving(false); toggleModal('teacher', false);
      return;
    }
    if (teacherForm.id) {
      const { error } = await supabase.from('teachers').update(payload).eq('id', teacherForm.id);
      if (error) setAdminAlert(error.message); else setTeachers(teachers.map((t: any) => (t.id === teacherForm.id ? { ...t, ...teacherForm } : t)));
    } else {
      const { data, error } = await supabase.from('teachers').insert(payload).select().single();
      if (error) setAdminAlert(error.message); else if (data) setTeachers([...teachers, { id: data.id, username: data.username, password: data.password, name: data.name, subjectIds: data.subject_ids || [] }]);
    }
    setSaving(false); toggleModal('teacher', false);
  };

  const saveSubject = async (e: any) => {
    e.preventDefault();
    setSaving(true);
    const payload = { class_id: subjectForm.class_id || null, code: subjectForm.code.trim().toUpperCase(), name: subjectForm.name.trim(), grade_level: subjectForm.grade };
    if (!supabase) {
      if (subjectForm.id) {
        setSubjects(subjects.map((s: any) => (s.id === subjectForm.id ? { ...s, ...payload } : s)));
        setSelectedBankClassId(payload.class_id || 'UMUM');
      } else {
        const newSub = { id: `sub-${Date.now()}`, ...payload };
        setSubjects([...subjects, newSub]);
        setSelectedBankClassId(payload.class_id || 'UMUM');
        setSelectedSubjectId(null);
      }
      setSaving(false); toggleModal('subject', false);
      return;
    }
    if (subjectForm.id) {
      const { error } = await supabase.from('subjects').update(payload).eq('id', subjectForm.id);
      if (error) setAdminAlert(error.message);
      else { setSubjects(subjects.map((s: any) => (s.id === subjectForm.id ? { ...s, ...payload } : s))); setSelectedBankClassId(payload.class_id || 'UMUM'); }
    } else {
      const { data, error } = await supabase.from('subjects').insert(payload).select().single();
      if (error) setAdminAlert(error.message);
      else if (data) { setSubjects([...subjects, data]); setSelectedBankClassId(data.class_id || 'UMUM'); setSelectedSubjectId(null); }
    }
    setSaving(false); toggleModal('subject', false);
  };

  const saveExam = async (e: any) => {
    e.preventDefault();
    if (examForm.start_time && examForm.end_time && examForm.end_time <= examForm.start_time) { setAdminAlert('Jam Selesai harus lebih akhir daripada Jam Mulai!'); return; }
    const normalizedToken = examForm.token.trim().toUpperCase();
    const duplicateExam = exams.find((ex: any) => ex.id !== examForm.id && ex.is_active && ex.token.toUpperCase() === normalizedToken);
    if (duplicateExam) {
      setAdminAlert(`Token "${normalizedToken}" sudah digunakan oleh jadwal ujian "${duplicateExam.title}". Gunakan token lain yang unik agar tidak bentrok antar kelas/mapel!`);
      return;
    }
    setSaving(true);
    const payload = { subject_id: examForm.subjectId, title: examForm.title.trim(), token: normalizedToken, duration_minutes: examForm.duration, exam_date: examForm.date || null, start_time: examForm.start_time || null, end_time: examForm.end_time || null, is_active: true };
    if (!supabase) {
      if (examForm.id) {
        setExams(exams.map((ex: any) => ex.id === examForm.id ? { ...ex, ...payload, subjectId: payload.subject_id, date: examForm.date, start_time: examForm.start_time, end_time: examForm.end_time } : ex));
      } else {
        setExams([{ id: `ex-${Date.now()}`, subjectId: payload.subject_id, title: payload.title, duration_minutes: payload.duration_minutes, token: payload.token, is_active: true, date: examForm.date, start_time: examForm.start_time, end_time: examForm.end_time }, ...exams]);
      }
      setSaving(false); toggleModal('exam', false);
      return;
    }
    const { data: existingTokenRow } = await supabase
      .from('exams')
      .select('id, title')
      .eq('token', normalizedToken)
      .eq('is_active', true)
      .neq('id', examForm.id || '00000000-0000-0000-0000-000000000000')
      .maybeSingle();
    if (existingTokenRow) {
      setSaving(false);
      setAdminAlert(`Token "${normalizedToken}" sudah aktif pada jadwal ujian "${existingTokenRow.title}". Harap gunakan token yang berbeda!`);
      return;
    }
    if (examForm.id) {
      const { error } = await supabase.from('exams').update(payload).eq('id', examForm.id);
      if (error) setAdminAlert(error.message);
      else setExams(exams.map((ex: any) => ex.id === examForm.id ? { ...ex, ...payload, subjectId: payload.subject_id, date: examForm.date, start_time: examForm.start_time, end_time: examForm.end_time } : ex));
    } else {
      const { data, error } = await supabase.from('exams').insert(payload).select().single();
      if (error) setAdminAlert(error.message);
      else if (data) setExams([{ id: data.id, subjectId: data.subject_id, title: data.title, duration_minutes: data.duration_minutes, token: data.token, is_active: data.is_active, date: data.exam_date || '', start_time: data.start_time || '', end_time: data.end_time || '' }, ...exams]);
    }
    setSaving(false); toggleModal('exam', false);
  };

  const handleAddExamTime = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetExam = exams.find((ex: ExamItem) => ex.id === addTimeForm.examId);
    if (!targetExam) return;
    const extraMins = Number(addTimeForm.extraMinutes);
    if (isNaN(extraMins) || extraMins < 1 || extraMins > 240) {
      setAdminAlert('Tambahan waktu harus antara 1 sampai 240 menit.');
      return;
    }

    const newDuration = Number(targetExam.duration_minutes || 0) + extraMins;
    const currentEndShort = targetExam.end_time ? targetExam.end_time.substring(0, 5) : '';
    const newEndTime = addTimeForm.extendEndTime && currentEndShort
      ? addMinutesToTimeString(currentEndShort, extraMins)
      : targetExam.end_time || null;

    setSaving(true);
    try {
      if (supabase) {
        const { error } = await supabase
          .from('exams')
          .update({
            duration_minutes: newDuration,
            ...(newEndTime !== null ? { end_time: newEndTime } : {})
          })
          .eq('id', targetExam.id);
        if (error) throw error;
      }

      setExams((prev: ExamItem[]) =>
        prev.map((ex) =>
          ex.id === targetExam.id
            ? {
                ...ex,
                duration_minutes: newDuration,
                end_time: newEndTime || ex.end_time
              }
            : ex
        )
      );

      const subName = subjects.find((s: SubjectItem) => s.id === targetExam.subjectId)?.name || 'Mata Pelajaran';
      toggleModal('addTime', false);
      setAdminAlert(
        `Berhasil menambahkan +${extraMins} menit untuk "${targetExam.title}" (${subName}). Durasi baru: ${newDuration} menit${newEndTime ? ` (batas akhir jadwal hingga ${newEndTime.substring(0, 5)} WIB)` : ''}. Sisa waktu siswa yang sedang mengerjakan otomatis bertambah.`
      );
    } catch (err: any) {
      setAdminAlert(`Gagal menambah waktu ujian: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const saveQuestion = async (e: any) => {
    e.preventDefault();
    if (!selectedSubjectId) return;

    const cleanedOptions = questionForm.options.map((t, i) => buildOptionHtml(t, questionForm.option_images[i] || '')).filter(Boolean);
    let payloadJson: any = {};
    let answerKeyJson: any = {};

    if (questionForm.question_type === 'multiple_choice') {
      if (!questionForm.correct || !cleanedOptions.includes(questionForm.correct)) { setAdminAlert('Pilih salah satu opsi yang terisi sebagai kunci jawaban yang benar.'); return; }
      payloadJson = { options: cleanedOptions };
      answerKeyJson = { correct: questionForm.correct };
    } else if (questionForm.question_type === 'complex_multiple_choice') {
      const validCorrects = questionForm.correctMultiple.filter((c) => cleanedOptions.includes(c));
      if (!validCorrects.length) { setAdminAlert('Pilih minimal 1 kunci jawaban benar untuk soal Pilihan Ganda Kompleks.'); return; }
      payloadJson = { options: cleanedOptions };
      answerKeyJson = { correct: validCorrects };
    } else if (questionForm.question_type === 'matching') {
      const cleanedPairs = questionForm.pairs.map((p) => ({ left: buildOptionHtml(p.left, p.leftImage), right: buildOptionHtml(p.right, p.rightImage) })).filter((p) => p.left && p.right);
      if (cleanedPairs.length < 2) { setAdminAlert('Minimal harus ada 2 pasangan untuk soal Menjodohkan.'); return; }
      payloadJson = { prompts: cleanedPairs.map((p) => p.left), matches: cleanedPairs.map((p) => p.right) };
      answerKeyJson = { pairs: cleanedPairs.map((p) => ({ prompt: p.left, match: p.right })) };
    } else if (questionForm.question_type === 'short_answer') {
      const built = buildOptionHtml(questionForm.shortAnswer, questionForm.shortAnswerImage);
      if (!built) { setAdminAlert('Kunci jawaban singkat wajib diisi.'); return; }
      answerKeyJson = { correct: built };
    }

    if (!questionForm.question_text.trim() && !questionForm.question_images.length) { setAdminAlert('Teks pertanyaan atau gambar soal tidak boleh kosong.'); return; }

    const parsedWeight = Number(questionForm.weight);
    if (isNaN(parsedWeight) || parsedWeight <= 0) { setAdminAlert('Bobot soal harus berupa angka lebih dari 0.'); return; }

    const imagesHtml = questionForm.question_images.map((src) => `<div class="my-3"><img src="${src}" alt="Gambar Soal" style="max-width: 100%; height: auto; border-radius: 12px;" /></div>`).join('');
    const dbPayload = {
      subject_id: selectedSubjectId, question_type: questionForm.question_type,
      question_text: [questionForm.question_text.trim(), imagesHtml].filter(Boolean).join('\n'),
      payload: payloadJson, answer_key: answerKeyJson,
      weight: parsedWeight,
      order_num: questions.filter((q: any) => q.subjectId === selectedSubjectId).length + 1
    };

    setSaving(true);
    if (!supabase) {
      if (questionForm.id) {
        setQuestions(questions.map((q: any) => q.id === questionForm.id ? { ...q, ...dbPayload } : q));
      } else {
        const sameTypeQs = questions.filter((q: any) => q.subjectId === selectedSubjectId && q.question_type === questionForm.question_type);
        const existingGroupTotalWeight = sameTypeQs.reduce((acc: number, q: any) => acc + getQuestionWeightValue(q), 0);
        const nextCount = sameTypeQs.length + 1;
        const adjustedPerItemWeight = sameTypeQs.length > 0 ? Number((existingGroupTotalWeight / nextCount).toFixed(6)) : parsedWeight;
        const newItem = { id: `q-${Date.now()}`, subjectId: selectedSubjectId, question_type: dbPayload.question_type, question_text: dbPayload.question_text, payload: dbPayload.payload, answer_key: dbPayload.answer_key, weight: adjustedPerItemWeight, order_num: dbPayload.order_num };
        setQuestions([
          ...questions.map((q: any) => q.subjectId === selectedSubjectId && q.question_type === questionForm.question_type ? { ...q, weight: adjustedPerItemWeight } : q),
          newItem
        ]);
      }
      setSaving(false); toggleModal('question', false);
      return;
    }

    if (questionForm.id) {
      const { error } = await supabase.from('questions').update(dbPayload).eq('id', questionForm.id);
      if (error) setAdminAlert(error.message);
      else setQuestions(questions.map((q: any) => q.id === questionForm.id ? { ...q, ...dbPayload } : q));
    } else {
      const sameTypeQs = questions.filter((q: any) => q.subjectId === selectedSubjectId && q.question_type === questionForm.question_type);
      const existingGroupTotalWeight = sameTypeQs.reduce((acc: number, q: any) => acc + getQuestionWeightValue(q), 0);
      const nextCount = sameTypeQs.length + 1;
      const adjustedPerItemWeight = sameTypeQs.length > 0
        ? Number((existingGroupTotalWeight / nextCount).toFixed(6))
        : parsedWeight;

      const { data, error } = await supabase
        .from('questions')
        .insert({ ...dbPayload, weight: adjustedPerItemWeight })
        .select()
        .single();

      if (error) {
        setAdminAlert(error.message);
      } else if (data) {
        if (sameTypeQs.length > 0) {
          await supabase
            .from('questions')
            .update({ weight: adjustedPerItemWeight })
            .eq('subject_id', selectedSubjectId)
            .eq('question_type', questionForm.question_type);
        }
        const newItem = {
          id: data.id,
          examId: data.exam_id,
          subjectId: data.subject_id,
          question_type: data.question_type,
          question_text: data.question_text,
          payload: data.payload,
          answer_key: data.answer_key,
          weight: adjustedPerItemWeight,
          order_num: data.order_num
        };
        setQuestions([
          ...questions.map((q: any) =>
            q.subjectId === selectedSubjectId && q.question_type === questionForm.question_type
              ? { ...q, weight: adjustedPerItemWeight }
              : q
          ),
          newItem
        ]);
      }
    }
    setSaving(false); toggleModal('question', false);
  };

  // Simpan pengaturan persentase total bobot soal per tipe untuk mata pelajaran yang sedang dipilih
  const openTypeWeightsModal = () => {
    if (!selectedSubjectId) return;
    const subjectQs = questions.filter((q: QuestionItem) => q.subjectId === selectedSubjectId);
    const totalAllWeight = subjectQs.reduce((acc: number, q: QuestionItem) => acc + getQuestionWeightValue(q), 0);

    const nextForm: Record<QuestionType, string> = {
      multiple_choice: '20',
      complex_multiple_choice: '20',
      matching: '20',
      short_answer: '20',
      essay: '20'
    };

    if (subjectQs.length > 0 && totalAllWeight > 0) {
      QUESTION_TYPES_LIST.forEach((item) => {
        const typeQs = subjectQs.filter((q: QuestionItem) => q.question_type === item.type);
        const typeWeightSum = typeQs.reduce((acc: number, q: QuestionItem) => acc + getQuestionWeightValue(q), 0);
        const pct = Math.round(((typeWeightSum / totalAllWeight) * 100) * 100) / 100;
        nextForm[item.type] = String(pct);
      });
    }

    setTypeWeightsForm(nextForm);
    toggleModal('weight', true);
  };

  const saveTypeWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId) return;

    const subjectQs = questions.filter((q: QuestionItem) => q.subjectId === selectedSubjectId);
    if (!subjectQs.length) {
      toggleModal('weight', false);
      setAdminAlert('Belum ada soal di mata pelajaran ini. Silakan tambahkan soal terlebih dahulu sebelum mengatur persentase bobot.');
      return;
    }

    const parsedPercentages: Record<QuestionType, number> = {} as Record<QuestionType, number>;
    let activeTotalPct = 0;

    for (const item of QUESTION_TYPES_LIST) {
      const val = Number(typeWeightsForm[item.type]);
      if (isNaN(val) || val < 0) {
        setAdminAlert(`Persentase untuk tipe "${item.label}" tidak boleh negatif.`);
        return;
      }
      const countOfType = subjectQs.filter((q: QuestionItem) => q.question_type === item.type).length;
      if (countOfType > 0 && val <= 0) {
        setAdminAlert(`Persentase untuk tipe "${item.label}" (memiliki ${countOfType} soal) harus lebih dari 0%.`);
        return;
      }
      parsedPercentages[item.type] = val;
      if (countOfType > 0) activeTotalPct += val;
    }

    if (Math.abs(activeTotalPct - 100) > 0.01) {
      setAdminAlert(`Total persentase untuk tipe soal yang tersedia harus tepat 100% (saat ini totalnya ${Math.round(activeTotalPct * 100) / 100}%).`);
      return;
    }

    setSaving(true);
    try {
      const typesPresent = Array.from(new Set(subjectQs.map((q: QuestionItem) => q.question_type))) as QuestionType[];
      const perItemWeightMap: Partial<Record<QuestionType, number>> = {};

      for (const qType of typesPresent) {
        const countOfType = subjectQs.filter((q: QuestionItem) => q.question_type === qType).length;
        const perItemWeight = Number((parsedPercentages[qType] / countOfType).toFixed(6));
        perItemWeightMap[qType] = perItemWeight;

        if (supabase) {
          const { error } = await supabase
            .from('questions')
            .update({ weight: perItemWeight })
            .eq('subject_id', selectedSubjectId)
            .eq('question_type', qType);
          if (error) throw error;
        }
      }

      const updatedQuestions = questions.map((q: QuestionItem) =>
        q.subjectId === selectedSubjectId && perItemWeightMap[q.question_type] !== undefined
          ? { ...q, weight: perItemWeightMap[q.question_type]! }
          : q
      );
      setQuestions(updatedQuestions);

      const subjectExamIds = exams.filter((ex: ExamItem) => ex.subjectId === selectedSubjectId).map((ex: ExamItem) => ex.id);
      const subjectUpdatedQs = updatedQuestions.filter((q: QuestionItem) => q.subjectId === selectedSubjectId);
      const affectedSessions = examSessions.filter(
        (sess: ExamSessionItem) => subjectExamIds.includes(sess.examId) && ['completed', 'locked'].includes(sess.status)
      );

      if (affectedSessions.length > 0 && subjectUpdatedQs.length > 0) {
        const scoreUpdates = affectedSessions.map((sess: ExamSessionItem) => ({
          id: sess.id,
          newScore: computeTotalSessionScore(subjectUpdatedQs, sess.answers)
        }));
        if (supabase) {
          await Promise.all(
            scoreUpdates.map((u: { id: string; newScore: number }) =>
              supabase.from('exam_sessions').update({ score: u.newScore }).eq('id', u.id)
            )
          );
        }
        const scoreMap = new Map(scoreUpdates.map((u: { id: string; newScore: number }) => [u.id, u.newScore]));
        setExamSessions((prev: ExamSessionItem[]) =>
          prev.map((sess) => (scoreMap.has(sess.id) ? { ...sess, score: scoreMap.get(sess.id)! } : sess))
        );
      }

      toggleModal('weight', false);
      setAdminAlert('Persentase bobot total per tipe soal berhasil disimpan (Total 100%) dan nilai ujian terkait telah diperbarui.');
    } catch (err: any) {
      setAdminAlert(`Gagal menyimpan bobot soal: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const deleteFromSupabase = (table: string, setter: any, items: any[], idKey: string, idVal: string, onAfter?: () => void) => {
    setAdminConfirm({
      message: 'Apakah Anda yakin ingin menghapus data ini dari database? Aksi ini tidak dapat dibatalkan.',
      action: async () => {
        if (!supabase) {
          setter(items.filter((i: any) => i[idKey] !== idVal));
          if (onAfter) onAfter();
          return;
        }
        const { error } = await supabase.from(table).delete().eq(idKey, idVal);
        if (error) setAdminAlert(`Gagal menghapus: ${error.message}`);
        else { setter(items.filter((i: any) => i[idKey] !== idVal)); if (onAfter) onAfter(); }
      }
    });
  };

  // Recap & Grading Helpers
  const getClassRecapMatrix = (classObj: ClassItem) => {
    const classStudents = students.filter((s: StudentItem) => s.classId === classObj.id).sort((a: StudentItem, b: StudentItem) => a.name.localeCompare(b.name));
    const classSubjects = visibleSubjects.filter((sub: SubjectItem) => {
      if (sub.class_id === classObj.id) return true;
      if (!sub.class_id) {
        const subExamIds = exams.filter((ex: ExamItem) => ex.subjectId === sub.id).map((ex: ExamItem) => ex.id);
        return examSessions.some((sess: ExamSessionItem) => subExamIds.includes(sess.examId) && classStudents.some((st: StudentItem) => st.nis === sess.nis));
      }
      return false;
    });

    const rows: ClassRecapRow[] = classStudents.map((st: StudentItem, idx: number) => {
      const scoresBySubject: Record<string, number | null> = {};
      const validScores: number[] = [];
      classSubjects.forEach((sub: SubjectItem) => {
        const subExamIds = exams.filter((ex: ExamItem) => ex.subjectId === sub.id).map((ex: ExamItem) => ex.id);
        const sessList = examSessions.filter((sess: ExamSessionItem) => sess.nis === st.nis && subExamIds.includes(sess.examId) && ['completed', 'locked'].includes(sess.status));
        if (sessList.length) {
          const best = Math.max(...sessList.map((s: ExamSessionItem) => Number(s.score || 0)));
          scoresBySubject[sub.id] = best;
          validScores.push(best);
        } else scoresBySubject[sub.id] = null;
      });
      const total = validScores.reduce((a, b) => a + b, 0);
      return { no: idx + 1, nis: st.nis, name: st.name, className: classObj.name, scoresBySubject, total: validScores.length ? total : '-', average: validScores.length ? (total / validScores.length).toFixed(1) : '-' };
    });

    const subjectAverages: Record<string, string> = {};
    classSubjects.forEach((sub: SubjectItem) => {
      const vals = rows.map((r) => r.scoresBySubject[sub.id]).filter((v): v is number => v !== null && v !== undefined);
      subjectAverages[sub.id] = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '-';
    });
    return { classObj, classSubjects, rows, subjectAverages };
  };

  const handleDownloadRekapPerKelas = (targetClassId: string) => {
    const targetClasses = targetClassId === 'ALL' ? classes : classes.filter((c: ClassItem) => c.id === targetClassId);
    if (!targetClasses.length) { setAdminAlert('Tidak ada data kelas untuk diunduh.'); return; }
    const exportDate = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const tablesHtml = targetClasses.map((cls: ClassItem) => {
      const { classSubjects, rows, subjectAverages } = getClassRecapMatrix(cls);
      const cols = 5 + classSubjects.length;
      const headers = classSubjects.map((sub: SubjectItem) => `<th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;text-align:center;">${sub.name}<br/><span style="font-size:11px;font-weight:normal;">(${sub.code})</span></th>`).join('');
      const body = !rows.length
        ? `<tr><td colspan="${cols}" style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#64748b;">Belum ada data siswa di kelas ${cls.name}</td></tr>`
        : rows.map((r) => `<tr><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${r.no}</td><td style="border:1px solid #cbd5e1;padding:7px;mso-number-format:'\\@';">${r.nis}</td><td style="border:1px solid #cbd5e1;padding:7px;">${r.name}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${r.className}</td>${classSubjects.map((sub: SubjectItem) => `<td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${r.scoresBySubject[sub.id] ?? '-'}</td>`).join('')}<td style="border:1px solid #cbd5e1;padding:7px;text-align:center;font-weight:bold;">${r.total}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;font-weight:bold;background-color:#f8fafc;">${r.average}</td></tr>`).join('');
      const avgRow = rows.length ? `<tr><td colspan="4" style="border:1px solid #cbd5e1;padding:7px;text-align:right;font-weight:bold;background-color:#ecfdf5;">Rata-rata Kelas per Mapel</td>${classSubjects.map((sub: SubjectItem) => `<td style="border:1px solid #cbd5e1;padding:7px;text-align:center;font-weight:bold;background-color:#ecfdf5;">${subjectAverages[sub.id]}</td>`).join('')}<td colspan="2" style="border:1px solid #cbd5e1;padding:7px;background-color:#ecfdf5;"></td></tr>` : '';
      return `<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:12px;margin-bottom:28px;"><thead><tr><th colspan="${cols}" style="font-size:15px;font-weight:bold;text-align:left;padding:8px 4px;color:#1e293b;">REKAP NILAI UJIAN - KELAS ${cls.name.toUpperCase()} (Dicetak: ${exportDate})</th></tr><tr><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:40px;">No</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:110px;">NIS</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;text-align:left;">Nama Siswa</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:100px;">Kelas</th>${headers}<th style="background-color:#065f46;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:85px;">Total</th><th style="background-color:#065f46;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:90px;">Rata-rata</th></tr></thead><tbody>${body}${avgRow}</tbody></table>`;
    }).join('');
    const clsName = classes.find((c: ClassItem) => c.id === targetClassId)?.name || 'Kelas';
    downloadExcelFile(tablesHtml, targetClassId === 'ALL' ? 'Rekap_Nilai_Semua_Kelas.xls' : `Rekap_Nilai_Kelas_${clsName.replace(/[^a-zA-Z0-9_-]/g, '_')}.xls`);
  };

  const getSessionGradingDetail = (sess: ExamSessionItem) => {
    const exam = exams.find((e: ExamItem) => e.id === sess.examId);
    const examQuestions = questions.filter((q: QuestionItem) => q.subjectId === exam?.subjectId);
    const pgQuestions = examQuestions.filter((q: QuestionItem) => q.question_type !== 'essay');
    const essayQuestions = examQuestions.filter((q: QuestionItem) => q.question_type === 'essay');
    const essayScoresMap: Record<string, any> = sess.answers?.__essay_scores || {};

    const pgCorrectCount = pgQuestions.reduce((acc: number, q: QuestionItem) => acc + evaluateObjectiveQuestion(q, sess.answers?.[q.id]), 0);
    const pgTotalWeight = pgQuestions.reduce((acc: number, q: QuestionItem) => acc + getQuestionWeightValue(q), 0);
    const pgEarnedWeight = pgQuestions.reduce((acc: number, q: QuestionItem) => acc + evaluateObjectiveQuestion(q, sess.answers?.[q.id]) * getQuestionWeightValue(q), 0);
    const pgScore = pgTotalWeight > 0 ? Math.round((pgEarnedWeight / pgTotalWeight) * 100) : null;

    let gradedEssayCount = 0;
    let essayScoreSum = 0;
    essayQuestions.forEach((q: QuestionItem) => {
      const v = essayScoresMap[q.id];
      if (v !== undefined && v !== null && v !== '' && !isNaN(Number(v))) { gradedEssayCount++; essayScoreSum += Number(v); }
    });
    const essayAvgScore = essayQuestions.length && gradedEssayCount ? Math.round((essayScoreSum / gradedEssayCount) * 10) / 10 : null;
    const isFullyGraded = ['completed', 'locked'].includes(sess.status) && (!essayQuestions.length || gradedEssayCount === essayQuestions.length);

    let totalWeight = 0, earnedWeight = 0;
    examQuestions.forEach((q: QuestionItem) => {
      const w = getQuestionWeightValue(q);
      totalWeight += w;
      earnedWeight += q.question_type !== 'essay' ? evaluateObjectiveQuestion(q, sess.answers?.[q.id]) * w : (Math.min(100, Math.max(0, Number(essayScoresMap[q.id] || 0))) / 100) * w;
    });
    const computedFinalScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : Number(sess.score || 0);
    return { exam, pgQuestions, essayQuestions, pgCorrectCount: Math.round(pgCorrectCount * 10) / 10, pgScore, gradedEssayCount, essayAvgScore, isFullyGraded, computedFinalScore: !essayQuestions.length ? Number(sess.score || computedFinalScore) : computedFinalScore };
  };

  const saveGradingScores = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSession) return;
    const { pgQuestions, essayQuestions } = getSessionGradingDetail(gradingSession);
    const cleanEssayScores: Record<string, number> = {};
    for (const eq of essayQuestions) {
      const raw = essayScoreInputs[eq.id];
      if (raw !== undefined && raw.trim() !== '') {
        const parsed = Number(raw);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) { setAdminAlert('Nilai setiap soal esai harus berupa angka antara 0 sampai 100.'); return; }
        cleanEssayScores[eq.id] = parsed;
      }
    }
    const allEssaysInputted = essayQuestions.every((eq: QuestionItem) => cleanEssayScores[eq.id] !== undefined);
    let totalWeight = 0, earnedWeight = 0;
    pgQuestions.forEach((q: QuestionItem) => { const w = getQuestionWeightValue(q); totalWeight += w; earnedWeight += evaluateObjectiveQuestion(q, gradingSession.answers?.[q.id]) * w; });
    essayQuestions.forEach((q: QuestionItem) => { const w = getQuestionWeightValue(q); totalWeight += w; earnedWeight += ((cleanEssayScores[q.id] ?? 0) / 100) * w; });

    const finalScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : Number(gradingSession.score || 0);
    const updatedAnswers = { ...(gradingSession.answers || {}), __essay_scores: cleanEssayScores, __is_fully_graded: allEssaysInputted, __graded_at: new Date().toISOString() };

    if (supabase) {
      setSaving(true);
      const { error } = await supabase.from('exam_sessions').update({ score: finalScore, answers: updatedAnswers }).eq('id', gradingSession.id);
      setSaving(false);
      if (error) { setAdminAlert(`Gagal menyimpan hasil koreksi: ${error.message}`); return; }
    }
    setExamSessions((prev: ExamSessionItem[]) => prev.map((i) => i.id === gradingSession.id ? { ...i, score: finalScore, answers: updatedAnswers } : i));
    setGradingSession(null);
    setAdminAlert(allEssaysInputted ? `Nilai koreksi untuk ${gradingSession.name} berhasil disimpan (100% Terinput). Nilai Akhir: ${finalScore}.` : `Sebagian nilai esai untuk ${gradingSession.name} disimpan. Lengkapi seluruh soal esai agar berstatus 100% Terinput.`);
  };

  const handleExportKoreksi100 = (targetExamId: string) => {
    const targetExam = visibleExams.find((ex: ExamItem) => ex.id === targetExamId);
    if (!targetExam) { setAdminAlert('Pilih paket ujian terlebih dahulu.'); return; }
    const targetSubject = subjects.find((s: SubjectItem) => s.id === targetExam.subjectId);
    const rows = examSessions
      .filter((s: ExamSessionItem) => s.examId === targetExamId && ['completed', 'locked'].includes(s.status) && (selectedKoreksiClassFilter === 'ALL' || s.className === selectedKoreksiClassFilter))
      .map((sess: ExamSessionItem) => ({ sess, detail: getSessionGradingDetail(sess) }))
      .filter((item: any) => item.detail.isFullyGraded)
      .sort((a: any, b: any) => a.sess.className.localeCompare(b.sess.className) || a.sess.name.localeCompare(b.sess.name));

    if (!rows.length) { setAdminAlert('Belum ada nilai siswa yang 100% selesai diinput pada ujian ini. Silakan selesaikan koreksi nilai terlebih dahulu.'); return; }
    const exportDate = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
    const bodyHtml = rows.map(({ sess, detail }: any, idx: number) => `<tr><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${idx + 1}</td><td style="border:1px solid #cbd5e1;padding:7px;mso-number-format:'\\@';">${sess.nis}</td><td style="border:1px solid #cbd5e1;padding:7px;">${sess.name}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${sess.className}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${detail.pgScore ?? '-'}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;">${detail.essayAvgScore ?? '-'}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;font-weight:bold;background-color:#ecfdf5;">${sess.score}</td><td style="border:1px solid #cbd5e1;padding:7px;text-align:center;color:#047857;font-weight:bold;">100% Terinput</td></tr>`).join('');
    const tableHtml = `<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:12px;"><thead><tr><th colspan="8" style="font-size:15px;font-weight:bold;text-align:left;padding:8px 4px;color:#1e293b;">HASIL KOREKSI NILAI (100% TERINPUT) - ${targetExam.title.toUpperCase()}</th></tr><tr><th colspan="8" style="font-size:12px;font-weight:normal;text-align:left;padding:0 4px 10px 4px;color:#475569;">Mata Pelajaran: ${targetSubject?.name || '-'} | Filter Kelas: ${selectedKoreksiClassFilter === 'ALL' ? 'Semua Kelas' : selectedKoreksiClassFilter} | Total 100% Terinput: ${rows.length} Siswa | Dicetak: ${exportDate}</th></tr><tr><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:40px;">No</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:110px;">NIS</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;text-align:left;">Nama Siswa</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:100px;">Kelas</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:90px;">Skor Otomatis</th><th style="background-color:#059669;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:90px;">Skor Esai</th><th style="background-color:#065f46;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:95px;">Nilai Akhir</th><th style="background-color:#065f46;color:#fff;font-weight:bold;border:1px solid #cbd5e1;padding:8px;width:120px;">Status Input</th></tr></thead><tbody>${bodyHtml}</tbody></table>`;
    downloadExcelFile(tableHtml, `Koreksi_Nilai_100Persen_${targetExam.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.xls`);
  };

  const navGroups = [
    {
      label: 'Pelaksanaan & Hasil',
      items: [
        { id: 'monitoring', label: 'Live Monitoring', icon: Activity },
        { id: 'koreksi', label: 'Koreksi Nilai', icon: CheckSquare },
        { id: 'rekap', label: 'Rekap Nilai', icon: Download }
      ]
    },
    {
      label: 'Ujian & Soal',
      items: [
        { id: 'exams', label: 'Jadwal & Ujian', icon: FileText },
        { id: 'questions', label: 'Bank Soal', icon: LayoutGrid }
      ]
    },
    ...(currentUser.role === 'admin' ? [{
      label: 'Master Data',
      items: [
        { id: 'teachers', label: 'Data Guru', icon: Briefcase },
        { id: 'classes', label: 'Data Kelas', icon: LayoutGrid },
        { id: 'students', label: 'Data Siswa', icon: Users }
      ]
    }] : [])
  ];

  const renderNavItems = () => navGroups.map((grp, idx) => (
    <React.Fragment key={grp.label}>
      <p className={`px-4 text-xs font-bold text-emerald-300/70 uppercase tracking-wider ${idx === 0 ? 'mt-4' : 'mt-8'} mb-2`}>{grp.label}</p>
      {grp.items.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => { setActiveTab(id as any); setMobileMenuOpen(false); }} className={`w-full text-left px-4 py-3 rounded-xl flex items-center transition font-semibold ${activeTab === id ? 'bg-gradient-to-r from-emerald-500 to-green-500 text-white shadow-lg shadow-emerald-950/40' : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'}`}>
          <Icon size={18} className="mr-3" /> {label}
        </button>
      ))}
    </React.Fragment>
  ));

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Mobile Header & Drawer */}
      <div className="md:hidden bg-gradient-to-r from-emerald-950 to-emerald-900 text-white p-4 flex justify-between items-center shadow-md sticky top-0 z-30">
        <div className="flex items-center gap-2 font-extrabold text-lg"><ShieldCheck className="text-emerald-400" size={24} /><span>{currentUser.role === 'admin' ? 'Admin Panel' : 'Panel Guru'}</span></div>
        <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 rounded-lg bg-emerald-800/70 text-emerald-100"><MenuIcon size={22} /></button>
      </div>
      {mobileMenuOpen && (
        <div className="md:hidden bg-emerald-950 text-emerald-100 p-4 space-y-2 border-b border-emerald-800 shadow-xl z-20">
          {renderNavItems()}
          <div className="pt-3 mt-3 border-t border-emerald-800 flex gap-2">
            <button onClick={() => { onRefresh(); setMobileMenuOpen(false); }} className="flex-1 px-3 py-2 rounded-xl bg-emerald-900 text-emerald-100 text-xs font-bold flex items-center justify-center"><RefreshCw size={14} className="mr-1.5" /> Sinkronkan Data</button>
            <button onClick={() => { localStorage.removeItem('cbt_admin_tab_v1'); onBack(); }} className="flex-1 px-3 py-2 rounded-xl bg-red-950/70 text-red-300 text-xs font-bold flex items-center justify-center"><LogOut size={14} className="mr-1.5" /> Keluar</button>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="w-64 bg-gradient-to-b from-emerald-950 via-emerald-900 to-green-950 text-emerald-100 hidden md:flex flex-col z-20 shadow-xl shrink-0">
        <div className="p-6 border-b border-emerald-800/70">
          <h1 className="font-extrabold text-white flex items-center text-xl tracking-tight"><ShieldCheck className="mr-2 text-emerald-400" size={28} /> {currentUser.role === 'admin' ? 'Admin Panel' : 'Panel Guru'}</h1>
          {currentUser.role === 'teacher' && <p className="text-xs text-emerald-300/80 mt-2 font-medium">{currentUser.name}</p>}
        </div>
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">{renderNavItems()}</nav>
        <div className="p-4 border-t border-emerald-800/70 space-y-2">
          <button onClick={onRefresh} className="w-full text-left px-4 py-2.5 rounded-xl flex items-center text-emerald-200/80 hover:text-white hover:bg-emerald-800/60 transition font-semibold text-sm"><RefreshCw size={16} className="mr-3" /> Sinkronkan Data</button>
          <button onClick={() => { localStorage.removeItem('cbt_admin_tab_v1'); onBack(); }} className="w-full text-left px-4 py-3 rounded-xl flex items-center text-emerald-200/80 hover:text-red-300 hover:bg-emerald-800/60 transition font-bold"><LogOut size={18} className="mr-3" /> Keluar</button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6 md:p-10 relative">
        {/* TAB 1: JADWAL & UJIAN */}
        {activeTab === 'exams' && (() => {
          const sortedVisibleExams = sortExamsList(visibleExams, examSortBy);
          return (
            <div className="max-w-5xl mx-auto animate-in fade-in duration-300">
              <div className="flex flex-wrap justify-between items-end gap-4 mb-8">
                <div>
                  <h2 className="text-3xl font-extrabold text-slate-800">Jadwal & Paket Ujian</h2>
                  <p className="text-slate-500 mt-1 font-medium">Atur tanggal, jam mulai, jam selesai, dan token agar siswa hanya dapat mengerjakan sesuai jadwal</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs">
                    <ArrowUpDown size={16} className="text-indigo-600 shrink-0" />
                    <select
                      aria-label="Urutkan Jadwal Ujian"
                      className="text-sm font-bold text-slate-700 bg-transparent outline-none cursor-pointer"
                      value={examSortBy}
                      onChange={(e) => setExamSortBy(e.target.value as any)}
                    >
                      <option value="status">Urutkan Status: Aktif/Hari Ini → Belum Dilaksanakan → Selesai</option>
                      <option value="active_today">Status: Aktif / Hari Ini</option>
                      <option value="upcoming">Status: Belum Dilaksanakan</option>
                      <option value="completed">Status: Sudah Selesai</option>
                    </select>
                  </div>
                  <button
                    onClick={() => {
                      if (!visibleSubjects.length) { setAdminAlert('Tambahkan Mapel terlebih dahulu di menu Bank Soal.'); return; }
                      const today = new Date();
                      const defaultDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                      setExamForm({ id: '', title: '', subjectId: visibleSubjects[0]?.id || '', token: '', duration: 90, date: defaultDate, start_time: '07:15', end_time: '08:15' });
                      toggleModal('exam', true);
                    }}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition flex items-center"
                  >
                    <PlusCircle size={18} className="mr-2" /> Buat Jadwal Ujian
                  </button>
                </div>
              </div>

              <div className="grid gap-4">
                {sortedVisibleExams.map((ex: any) => {
                  const sub = subjects.find((s: any) => s.id === ex.subjectId);
                  const subClass = classes.find((c: any) => c.id === sub?.class_id);
                  const now = new Date();
                  const curDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                  const curTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
                  const startStr = ex.start_time?.substring(0, 5) || '';
                  const endStr = ex.end_time?.substring(0, 5) || '';

                  let status = { label: 'Jadwal Fleksibel', style: 'bg-slate-100 text-slate-600' };
                  if (ex.date) {
                    if (curDate < ex.date || (curDate === ex.date && startStr && curTime < startStr)) status = { label: 'Belum Mulai / Terjadwal', style: 'bg-amber-100 text-amber-800' };
                    else if (curDate > ex.date || (curDate === ex.date && endStr && curTime > endStr)) status = { label: 'Waktu Ujian Berakhir', style: 'bg-red-100 text-red-700' };
                    else status = { label: 'Sedang Berlangsung', style: 'bg-emerald-100 text-emerald-800' };
                  }
                  const fmtDate = ex.date ? new Date(ex.date + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Tanggal belum diatur';

                  return (
                    <div key={ex.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:shadow-md transition">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold bg-indigo-100 text-indigo-800 px-3 py-1 rounded-lg uppercase">{sub?.name || 'Mapel'}</span>
                          {subClass && <span className="text-xs font-bold bg-slate-100 text-slate-700 px-3 py-1 rounded-lg">{subClass.name}</span>}
                          <span className={`text-xs font-extrabold px-3 py-1 rounded-full ${status.style}`}>{status.label}</span>
                        </div>
                        <h3 className="font-extrabold text-xl text-slate-800">{ex.title}</h3>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600 font-medium pt-1">
                          <span className="inline-flex items-center"><Calendar size={16} className="mr-1.5 text-indigo-500" /><strong className="text-slate-800">{fmtDate}</strong></span>
                          <span className="inline-flex items-center"><Clock size={16} className="mr-1.5 text-indigo-500" />Jam: <strong className="text-slate-800 ml-1">{startStr || '--:--'} - {endStr || '--:--'} WIB</strong></span>
                          <span>Token: <strong className="font-mono text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-100">{ex.token}</strong></span>
                          <span>Durasi: <strong className="text-slate-800">{ex.duration_minutes} Menit</strong></span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 self-end md:self-center">
                        <button
                          type="button"
                          title="Tambah Waktu Ujian per Mapel (Kendala Teknis / Darurat)"
                          onClick={() => {
                            setAddTimeForm({ examId: ex.id, extraMinutes: 15, extendEndTime: Boolean(ex.end_time), reason: '' });
                            toggleModal('addTime', true);
                          }}
                          className="px-3.5 py-2.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
                        >
                          <Clock size={16} /> + Tambah Waktu
                        </button>
                        <button onClick={() => { setExamForm({ id: ex.id, title: ex.title, subjectId: ex.subjectId, token: ex.token, duration: ex.duration_minutes, date: ex.date || '', start_time: ex.start_time || '', end_time: ex.end_time || '' }); toggleModal('exam', true); }} className="p-2.5 text-amber-500 bg-amber-50 hover:bg-amber-100 rounded-xl transition"><Edit size={18} /></button>
                        <button onClick={() => deleteFromSupabase('exams', setExams, exams, 'id', ex.id)} className="p-2.5 text-red-500 bg-red-50 hover:bg-red-100 rounded-xl transition"><Trash2 size={18} /></button>
                      </div>
                    </div>
                  );
                })}
                {!sortedVisibleExams.length && <div className="p-12 text-center bg-white border border-dashed border-slate-300 rounded-3xl text-slate-500 font-medium">Belum ada paket ujian dibuat.</div>}
              </div>
            </div>
          );
        })()}

        {/* TAB 2: BANK SOAL */}
        {activeTab === 'questions' && (
          <div className="max-w-6xl mx-auto animate-in fade-in duration-300">
            <div className="flex flex-wrap justify-between items-end gap-4 mb-6">
              <div>
                <h2 className="text-3xl font-extrabold text-slate-800">Bank Soal</h2>
                <p className="text-slate-500 mt-1 font-medium">{selectedSubjectId ? 'Lihat, tambah, atau edit butir soal pada mata pelajaran terpilih' : 'Pilih tab kelas, lalu klik kartu mata pelajaran untuk melihat dan mengedit soal'}</p>
              </div>
              {currentUser.role === 'admin' && !selectedSubjectId && (
                <button onClick={() => { setSubjectForm({ id: '', code: '', name: '', grade: '', class_id: selectedBankClassId === 'UMUM' ? '' : selectedBankClassId }); toggleModal('subject', true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition flex items-center">
                  <PlusCircle size={18} className="mr-2" /> Tambah Mapel
                </button>
              )}
            </div>

            <div className="bg-white p-2 rounded-2xl border border-slate-200 shadow-sm mb-6 flex overflow-x-auto gap-2">
              {classes.map((cls: any) => {
                const count = visibleSubjects.filter((s: any) => s.class_id === cls.id).length;
                const isActive = selectedBankClassId === cls.id;
                return (
                  <button key={cls.id} onClick={() => { setSelectedBankClassId(cls.id); setSelectedSubjectId(null); }} className={`px-5 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap transition-all flex items-center gap-2 ${isActive ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                    <span>{cls.name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{count}</span>
                  </button>
                );
              })}
              {(visibleSubjects.some((s: any) => !s.class_id) || !classes.length) && (
                <button onClick={() => { setSelectedBankClassId('UMUM'); setSelectedSubjectId(null); }} className={`px-5 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap transition-all flex items-center gap-2 ${selectedBankClassId === 'UMUM' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
                  <span>Umum</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${selectedBankClassId === 'UMUM' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{visibleSubjects.filter((s: any) => !s.class_id).length}</span>
                </button>
              )}
            </div>

            {!selectedSubjectId ? (
              !filteredBankSubjects.length ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center">
                  <div className="w-16 h-16 bg-indigo-50 text-indigo-500 rounded-2xl flex items-center justify-center mx-auto mb-4"><BookOpen size={32} /></div>
                  <h3 className="text-lg font-extrabold text-slate-800 mb-1">Belum Ada Mata Pelajaran di {activeClassObj ? activeClassObj.name : 'Kategori Ini'}</h3>
                  <p className="text-slate-500 text-sm font-medium mb-6 max-w-md mx-auto">Tambahkan mata pelajaran untuk kelas ini agar Anda dapat mulai menyusun bank soal.</p>
                  {currentUser.role === 'admin' && (
                    <button onClick={() => { setSubjectForm({ id: '', code: '', name: '', grade: '', class_id: selectedBankClassId === 'UMUM' ? '' : selectedBankClassId }); toggleModal('subject', true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition inline-flex items-center">
                      <PlusCircle size={18} className="mr-2" /> Tambah Mapel di {activeClassObj ? activeClassObj.name : 'Umum'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredBankSubjects.map((sub: any) => {
                    const subQs = questions.filter((q: any) => q.subjectId === sub.id);
                    const subClass = classes.find((c: any) => c.id === sub.class_id);
                    return (
                      <div key={sub.id} onClick={() => setSelectedSubjectId(sub.id)} className="group bg-white rounded-3xl border border-slate-200 p-6 shadow-sm hover:shadow-xl hover:border-indigo-300 transition-all duration-200 cursor-pointer flex flex-col justify-between relative overflow-hidden">
                        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-indigo-500 to-blue-500 opacity-80 group-hover:opacity-100 transition-opacity" />
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors flex items-center justify-center shrink-0"><BookOpen size={22} /></div>
                              <div>
                                <span className="inline-block font-mono text-xs font-extrabold tracking-wider uppercase px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">{sub.code}</span>
                                <p className="text-xs font-semibold text-slate-400 mt-0.5">{subClass ? subClass.name : 'Umum'}</p>
                              </div>
                            </div>
                            {currentUser.role === 'admin' && (
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button title="Edit Mata Pelajaran" onClick={() => { setSubjectForm({ id: sub.id, code: sub.code, name: sub.name, grade: sub.grade_level || '', class_id: sub.class_id || '' }); toggleModal('subject', true); }} className="p-2 text-amber-500 hover:bg-amber-50 rounded-xl transition"><Edit size={16} /></button>
                                <button title="Hapus Mata Pelajaran" onClick={() => deleteFromSupabase('subjects', setSubjects, subjects, 'id', sub.id, () => { if (selectedSubjectId === sub.id) setSelectedSubjectId(null); })} className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition"><Trash2 size={16} /></button>
                              </div>
                            )}
                          </div>
                          <h3 className="text-xl font-extrabold text-slate-800 group-hover:text-indigo-600 transition-colors line-clamp-2 mb-2">{sub.name}</h3>
                        </div>
                        <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                          <div>
                            <span className="text-sm font-extrabold text-slate-700">{subQs.length} Soal</span>
                            {subQs.length > 0 && <span className="text-xs text-slate-400 font-semibold ml-2">({subQs.filter((q: any) => q.question_type !== 'essay').length} Objektif • {subQs.filter((q: any) => q.question_type === 'essay').length} Esai)</span>}
                          </div>
                          <span className="inline-flex items-center text-xs font-extrabold text-indigo-600 group-hover:translate-x-1 transition-transform">Lihat & Edit <ChevronRight size={16} className="ml-0.5" /></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              <div className="animate-in fade-in duration-200">
                <div className="bg-white rounded-3xl border border-slate-200 p-5 mb-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <button onClick={() => setSelectedSubjectId(null)} className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition flex items-center text-sm shrink-0"><ArrowLeft size={16} className="mr-2" /> Kembali</button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold bg-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-md uppercase">{activeSubject?.code}</span>
                        <span className="text-xs font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-md">{activeClassObj ? activeClassObj.name : 'Umum'}</span>
                      </div>
                      <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{activeSubject?.name}</h3>
                    </div>
                  </div>
                  {currentUser.role === 'admin' && activeSubject && (
                    <button onClick={() => { setSubjectForm({ id: activeSubject.id, code: activeSubject.code, name: activeSubject.name, grade: activeSubject.grade_level || '', class_id: activeSubject.class_id || '' }); toggleModal('subject', true); }} className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold rounded-xl transition flex items-center text-sm self-start sm:self-center">
                      <Edit size={16} className="mr-2" /> Edit Info Mapel
                    </button>
                  )}
                </div>

                <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3">
                    <span className="font-bold text-slate-700">Daftar Soal ({filteredQuestions.length} Soal)</span>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={openTypeWeightsModal} className="text-sm px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold rounded-lg transition flex items-center shadow-2xs">
                        <SlidersIcon size={16} className="mr-1.5" /> Atur Bobot Soal
                      </button>
                      <label className="text-sm px-4 py-2 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition flex items-center cursor-pointer shadow-sm">
                        <FileText size={16} className="mr-1.5" /> Import Word (.docx)
                        <input type="file" accept=".docx" className="hidden" onChange={handleImportWordSoal} />
                      </label>
                      <button onClick={() => { setShowMathPalette(false); setShowImageUrlInput(false); setImageUrlDraft(''); setQuestionForm({ ...defaultQuestionForm, weight: getSubjectDefaultWeightForType(selectedSubjectId, 'multiple_choice') }); toggleModal('question', true); }} className="text-sm px-4 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition flex items-center shadow-sm">
                        <PlusCircle size={16} className="mr-1.5" /> Tambah Soal
                      </button>
                    </div>
                  </div>
                  <table className="w-full text-left text-sm text-slate-600">
                    <thead className="bg-white border-b border-slate-100">
                      <tr><th className="px-6 py-4 font-bold w-12">No</th><th className="px-6 py-4 font-bold">Pertanyaan</th><th className="px-6 py-4 font-bold">Tipe</th><th className="px-6 py-4 font-bold text-center">Bobot</th><th className="px-6 py-4 font-bold text-center">Aksi</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {!filteredQuestions.length ? (
                        <tr><td colSpan={5} className="px-6 py-10 text-center text-slate-500 font-medium">Belum ada soal pada mata pelajaran ini. Klik <strong>+ Tambah Soal</strong> atau <strong>Import Word</strong> untuk mulai menambahkan.</td></tr>
                      ) : filteredQuestions.map((q: any, idx: number) => {
                        const { text: previewText, images: previewImages } = extractImagesFromHtml(q.question_text);
                        const singleKeyParts = ['multiple_choice', 'short_answer'].includes(q.question_type) && q.answer_key?.correct ? extractOptionParts(q.answer_key.correct) : null;
                        const matchingEntries = q.question_type === 'matching' ? Object.entries(extractMatchingAnswerMap(q.answer_key)) : [];

                        return (
                          <tr key={q.id} className="hover:bg-slate-50 transition">
                            <td className="px-6 py-4 font-semibold">{idx + 1}</td>
                            <td className="px-6 py-4">
                              <div className="line-clamp-2 font-medium text-slate-800 leading-relaxed [&_u]:underline [&_u]:underline-offset-[5px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(previewText) || (previewImages.length ? '<em>(Soal Gambar)</em>' : '') }} />
                              {previewImages.length > 0 && <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md mt-1 mr-2"><ImageIcon size={12} /> {previewImages.length} Gambar</span>}
                              {singleKeyParts && (
                                <span className="text-xs text-emerald-600 font-bold mt-1 inline-flex items-center gap-1">
                                  Kunci: <span className="[&_u]:underline [&_u]:underline-offset-[4px]" dangerouslySetInnerHTML={{ __html: formatMathHtml(singleKeyParts.text) || '' }} />
                                  {singleKeyParts.image && <span className="inline-flex items-center gap-0.5 text-[11px] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded"><ImageIcon size={11} /> Gambar</span>}
                                </span>
                              )}
                              {q.question_type === 'complex_multiple_choice' && Array.isArray(q.answer_key?.correct) && q.answer_key.correct.length > 0 && (
                                <span className="text-xs text-emerald-600 font-bold mt-1 inline-block">
                                  Kunci: <span className="[&_u]:underline [&_u]:underline-offset-[4px]" dangerouslySetInnerHTML={{ __html: q.answer_key.correct.map((c: string) => extractOptionParts(c).text ? formatMathHtml(extractOptionParts(c).text) : '[Gambar]').join(', ') }} />
                                </span>
                              )}
                              {matchingEntries.length > 0 && (
                                <span className="text-xs text-emerald-600 font-bold mt-1 inline-block">
                                  Pasangan: {matchingEntries.map(([l, r]) => `${stripHtmlForPlainText(extractOptionParts(l).text) || '[Gambar]'}  ${stripHtmlForPlainText(extractOptionParts(r).text) || '[Gambar]'}`).join(' | ')}
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4"><span className="bg-slate-100 text-slate-600 px-2 py-1 rounded-md text-xs font-bold uppercase whitespace-nowrap">{getQuestionTypeLabel(q.question_type)}</span></td>
                            <td className="px-6 py-4 text-center"><span className="bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-lg text-xs font-extrabold">{getQuestionWeightValue(q)}</span></td>
                            <td className="px-6 py-4 text-center">
                              <div className="flex gap-1 justify-center">
                                <button
                                  onClick={() => {
                                    const opts = q.payload?.options || [];
                                    const parsedOpts = [0, 1, 2, 3, 4].map((i) => extractOptionParts(opts[i] || ''));
                                    let existingPairs = defaultQuestionForm.pairs;
                                    if (q.question_type === 'matching') {
                                      const ansEntries = Object.entries(extractMatchingAnswerMap(q.answer_key));
                                      const { leftItems, rightItems } = extractMatchingItems(q.payload);
                                      const rawPairs = ansEntries.length ? ansEntries : leftItems.map((l, i) => [l, rightItems[i] || ''] as [string, string]);
                                      if (rawPairs.length) existingPairs = rawPairs.map(([l, r]) => ({ left: extractOptionParts(l).text, leftImage: extractOptionParts(l).image, right: extractOptionParts(r).text, rightImage: extractOptionParts(r).image }));
                                    }
                                    const parsedShort = q.question_type === 'short_answer' ? extractOptionParts(q.answer_key?.correct || '') : { text: '', image: '' };
                                    const { text: cleanText, images } = extractImagesFromHtml(q.question_text);
                                    setShowMathPalette(false); setShowImageUrlInput(false); setImageUrlDraft('');
                                    setQuestionForm({
                                      id: q.id, question_type: q.question_type, question_text: cleanText, question_images: images,
                                      options: parsedOpts.map((p) => p.text), option_images: parsedOpts.map((p) => p.image),
                                      correct: q.question_type === 'multiple_choice' ? (q.answer_key?.correct || '') : '',
                                      correctMultiple: q.question_type === 'complex_multiple_choice' && Array.isArray(q.answer_key?.correct) ? q.answer_key.correct : [],
                                      pairs: existingPairs, shortAnswer: parsedShort.text, shortAnswerImage: parsedShort.image,
                                      weight: getQuestionWeightValue(q)
                                    });
                                    toggleModal('question', true);
                                  }}
                                  className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg"
                                >
                                  <Edit size={16} />
                                </button>
                                <button onClick={() => deleteFromSupabase('questions', setQuestions, questions, 'id', q.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DATA SISWA */}
        {activeTab === 'students' && (() => {
          const filteredStudentsList = students.filter((s: any) => selectedClassFilter === 'ALL' || s.classId === selectedClassFilter);
          return (
            <div className="max-w-5xl mx-auto animate-in fade-in duration-300">
              <div className="flex justify-between items-end mb-6 flex-wrap gap-3">
                <h2 className="text-3xl font-extrabold text-slate-800">Data Siswa</h2>
                <div className="flex gap-2 flex-wrap justify-end">
                  <select className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 outline-none" value={selectedClassFilter} onChange={(e) => setSelectedClassFilter(e.target.value)}>
                    <option value="ALL">Semua Kelas</option>
                    {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => openPrintCardModal(filteredStudentsList)}
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-md transition flex items-center text-sm"
                  >
                    <Printer size={18} className="mr-2" /> Cetak Kartu Peserta ({filteredStudentsList.length})
                  </button>
                  <label className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition flex items-center cursor-pointer text-sm">
                    <Download size={18} className="mr-2" /> Import Excel
                    <input type="file" accept=".xlsx, .xls" className="hidden" onChange={handleImportExcelSiswa} />
                  </label>
                  <button onClick={() => { setStudentForm({ oldNis: '', nis: '', name: '', classId: '' }); toggleModal('student', true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition flex items-center text-sm"><PlusCircle size={18} className="mr-2" /> Tambah Siswa</button>
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr><th className="px-6 py-4 font-bold">NIS</th><th className="px-6 py-4 font-bold">Nama Lengkap</th><th className="px-6 py-4 font-bold">Kelas</th><th className="px-6 py-4 font-bold text-center">Aksi</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {!filteredStudentsList.length ? (
                      <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-500 font-medium">Belum ada data siswa terdaftar.</td></tr>
                    ) : filteredStudentsList.map((s: any) => (
                      <tr key={s.nis} className="hover:bg-slate-50 transition">
                        <td className="px-6 py-4 font-mono font-bold text-slate-800">{s.nis}</td>
                        <td className="px-6 py-4 font-bold text-slate-800">{s.name}</td>
                        <td className="px-6 py-4"><span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg font-bold text-xs">{s.className}</span></td>
                        <td className="px-6 py-4 text-center">
                          <div className="flex gap-1 justify-center">
                            <button
                              type="button"
                              title="Cetak Kartu Peserta Siswa Ini"
                              onClick={() => openPrintCardModal([s])}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                            >
                              <Printer size={16} />
                            </button>
                            <button onClick={() => { setStudentForm({ oldNis: s.nis, nis: s.nis, name: s.name, classId: s.classId }); toggleModal('student', true); }} className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg"><Edit size={16} /></button>
                            <button onClick={() => deleteFromSupabase('students', setStudents, students, 'nis', s.nis)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* TAB 4: DATA KELAS */}
        {activeTab === 'classes' && currentUser.role === 'admin' && (
          <div className="max-w-4xl mx-auto animate-in fade-in duration-300">
            <div className="flex justify-between items-end mb-6">
              <div>
                <h2 className="text-3xl font-extrabold text-slate-800">Data Kelas</h2>
                <p className="text-slate-500 mt-1 font-medium">Daftar kelas otomatis tersinkronisasi dengan Tab Kelas pada Bank Soal</p>
              </div>
              <button onClick={() => { setClassForm({ id: '', name: '' }); toggleModal('class', true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition flex items-center"><PlusCircle size={18} className="mr-2" /> Tambah Kelas</button>
            </div>

            <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr><th className="px-6 py-4 font-bold">Nama Kelas</th><th className="px-6 py-4 font-bold text-center">Jumlah Mapel</th><th className="px-6 py-4 font-bold text-center">Jumlah Siswa</th><th className="px-6 py-4 font-bold text-center">Aksi</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!classes.length ? (
                    <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-500 font-medium">Belum ada data kelas terdaftar.</td></tr>
                  ) : classes.map((c: any) => (
                    <tr key={c.id} className="hover:bg-slate-50 transition">
                      <td className="px-6 py-4 font-bold text-slate-800">{c.name}</td>
                      <td className="px-6 py-4 text-center"><span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg font-bold text-xs">{subjects.filter((s: any) => s.class_id === c.id).length} Mapel</span></td>
                      <td className="px-6 py-4 text-center"><span className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-lg font-bold text-xs">{students.filter((s: any) => s.classId === c.id).length} Siswa</span></td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex gap-1 justify-center">
                          <button onClick={() => { setClassForm({ id: c.id, name: c.name }); toggleModal('class', true); }} className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg"><Edit size={16} /></button>
                          <button onClick={() => deleteFromSupabase('classes', setClasses, classes, 'id', c.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: DATA GURU */}
        {activeTab === 'teachers' && currentUser.role === 'admin' && (
          <div className="max-w-5xl mx-auto animate-in fade-in duration-300">
            <div className="flex justify-between items-end mb-6">
              <div><h2 className="text-3xl font-extrabold text-slate-800">Data Guru</h2><p className="text-slate-500 mt-1 font-medium">Kelola akun guru dan tugas mata pelajaran</p></div>
              <button onClick={() => { setTeacherForm({ id: '', username: '', password: '', name: '', subjectIds: [] }); toggleModal('teacher', true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition flex items-center"><PlusCircle size={18} className="mr-2" /> Tambah Guru</button>
            </div>

            <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr><th className="px-6 py-4 font-bold">Nama Guru</th><th className="px-6 py-4 font-bold">Username</th><th className="px-6 py-4 font-bold">Mapel yang Diampu</th><th className="px-6 py-4 font-bold text-center">Aksi</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!teachers.length ? (
                    <tr><td colSpan={4} className="px-6 py-8 text-center text-slate-500 font-medium">Belum ada akun guru terdaftar.</td></tr>
                  ) : teachers.map((t: any) => (
                    <tr key={t.id} className="hover:bg-slate-50 transition">
                      <td className="px-6 py-4 font-bold text-slate-800">{t.name}</td>
                      <td className="px-6 py-4 font-mono font-medium">{t.username}</td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-1">
                          {t.subjectIds.map((sid: string) => {
                            const mapel = subjects.find((s: any) => s.id === sid);
                            const mapelClass = classes.find((c: any) => c.id === mapel?.class_id);
                            return <span key={sid} className="bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-1 rounded-md text-xs font-bold">{mapel?.name || 'Mata Pelajaran'}{mapelClass ? ` (${mapelClass.name})` : ''}</span>;
                          })}
                          {!t.subjectIds.length && <span className="text-slate-400 italic text-xs">Belum ada mapel</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex gap-1 justify-center">
                          <button onClick={() => { setTeacherForm({ id: t.id, username: t.username, password: t.password, name: t.name, subjectIds: t.subjectIds }); toggleModal('teacher', true); }} className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg"><Edit size={16} /></button>
                          <button onClick={() => deleteFromSupabase('teachers', setTeachers, teachers, 'id', t.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: LIVE MONITORING */}
        {activeTab === 'monitoring' && (() => {
          const now = new Date();
          const curDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
          const curTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

          const visibleSessions = examSessions.filter((s: any) => {
            if (!visibleExamIds.includes(s.examId)) return false;

            if (monitoringStatusFilter === 'completed') {
              return s.status === 'completed';
            }

            if (monitoringStatusFilter === 'active') {
              // Sembunyikan siswa yang sudah menyelesaikan ujian
              if (s.status === 'completed') return false;
            }

            return true;
          });
          const sortedMonitoringSessions = sortSessionsList(visibleSessions, monitoringSortBy);
          return (
            <div className="max-w-6xl mx-auto animate-in fade-in duration-300">
              <div className="flex flex-wrap justify-between items-end gap-4 mb-6">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-3xl font-extrabold text-slate-800">Live Monitoring</h2>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800"><span className="w-2 h-2 mr-1.5 bg-emerald-500 rounded-full animate-pulse" /> Realtime</span>
                  </div>
                  <p className="text-slate-500 mt-1 font-medium">Pantau status ujian siswa secara langsung dan reset sesi (Reset Login).</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs">
                    <select
                      aria-label="Filter Status Live Monitoring"
                      className="text-sm font-bold text-slate-700 bg-transparent outline-none cursor-pointer"
                      value={monitoringStatusFilter}
                      onChange={(e) => setMonitoringStatusFilter(e.target.value as any)}
                    >
                      <option value="active">Status: Sedang Ujian / Terkunci</option>
                      <option value="completed">Status: Sudah Selesai</option>
                      <option value="all">Status: Semua Aktivitas</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs">
                    <ArrowUpDown size={16} className="text-indigo-600 shrink-0" />
                    <select
                      aria-label="Urutkan Live Monitoring"
                      className="text-sm font-bold text-slate-700 bg-transparent outline-none cursor-pointer"
                      value={monitoringSortBy}
                      onChange={(e) => setMonitoringSortBy(e.target.value as any)}
                    >
                      <option value="default">Urutkan: Aktivitas Terbaru</option>
                      <option value="date_asc">Hari & Tanggal (Terawal → Terakhir)</option>
                      <option value="date_desc">Hari & Tanggal (Terakhir → Terawal)</option>
                      <option value="time_asc">Waktu Ujian (Pagi → Sore)</option>
                      <option value="time_desc">Waktu Ujian (Sore → Pagi)</option>
                      <option value="class_asc">Kelas (A → Z)</option>
                      <option value="class_desc">Kelas (Z → A)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-600">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-4 font-bold">NIS</th>
                        <th className="px-6 py-4 font-bold">Nama Siswa</th>
                        <th className="px-6 py-4 font-bold">Kelas</th>
                        <th className="px-6 py-4 font-bold">Paket Ujian</th>
                        <th className="px-6 py-4 font-bold text-center">Progres</th>
                        <th className="px-6 py-4 font-bold text-center">Status</th>
                        <th className="px-6 py-4 font-bold text-center">Pelanggaran</th>
                        <th className="px-6 py-4 font-bold text-center">Nilai</th>
                        <th className="px-6 py-4 font-bold text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {!sortedMonitoringSessions.length ? (
                        <tr><td colSpan={9} className="px-6 py-10 text-center text-slate-500 font-medium">Tidak ada data aktivitas peserta ujian untuk filter ini.</td></tr>
                      ) : sortedMonitoringSessions.map((s: ExamSessionItem) => {
                        const ex = exams.find((e: ExamItem) => e.id === s.examId);
                        const sub = subjects.find((sb: SubjectItem) => sb.id === ex?.subjectId);
                        const examQs = questions.filter((q: QuestionItem) => q.subjectId === ex?.subjectId);
                        const totalQs = examQs.length;
                        const answeredQs = examQs.filter((q: QuestionItem) => isQuestionAnswered(q, s.answers?.[q.id])).length;
                        const progressPct = totalQs > 0 ? Math.min(100, Math.round((answeredQs / totalQs) * 100)) : 0;
                        const badge =
                          s.status === 'completed'
                            ? { label: 'Selesai', cls: 'bg-emerald-100 text-emerald-700' }
                            : s.status === 'locked'
                            ? { label: 'Terkunci', cls: 'bg-red-100 text-red-700' }
                            : { label: 'Mengerjakan', cls: 'bg-amber-100 text-amber-800' };

                        return (
                          <tr key={s.id} className="hover:bg-slate-50 transition">
                            <td className="px-6 py-4 font-mono font-bold text-slate-800">{s.nis}</td>
                            <td className="px-6 py-4 font-bold text-slate-800">{s.name}</td>
                            <td className="px-6 py-4"><span className="bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-lg font-bold text-xs">{s.className}</span></td>
                            <td className="px-6 py-4">
                              <p className="font-bold text-slate-800 text-xs">{ex?.title || 'Paket Ujian'}</p>
                              <p className="text-[11px] text-slate-500">{sub?.name || '-'}</p>
                            </td>
                            <td className="px-6 py-4">
                              <div className="min-w-[115px] max-w-[140px] mx-auto">
                                <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                                  <span className="text-slate-700">{answeredQs}/{totalQs} Soal</span>
                                  <span className={s.status === 'completed' || progressPct === 100 ? 'text-emerald-600' : 'text-indigo-600'}>{progressPct}%</span>
                                </div>
                                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${s.status === 'completed' || progressPct === 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                                    style={{ width: `${progressPct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${badge.cls}`}>{badge.label}</span>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`font-extrabold ${s.violations > 0 ? 'text-red-600' : 'text-slate-500'}`}>{s.violations}/3</span>
                            </td>
                            <td className="px-6 py-4 text-center font-extrabold text-slate-800">
                              {s.status === 'in_progress' ? '-' : s.score}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                {s.status !== 'completed' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAdminConfirm({
                                        message: `Hitung nilai dari jawaban terakhir yang tersimpan di server dan selesaikan paksa sesi ujian untuk ${s.name} (${s.nis})?`,
                                        action: async () => {
                                          const exObj = exams.find((e: ExamItem) => e.id === s.examId);
                                          let latestAnswers = s.answers || {};
                                          let subjectId = exObj?.subjectId;

                                          if (supabase) {
                                            const { data: freshSess, error: fetchErr } = await supabase
                                              .from('exam_sessions')
                                              .select('answers, exam_id')
                                              .eq('id', s.id)
                                              .maybeSingle();
                                            if (fetchErr) {
                                              setAdminAlert(`Gagal mengambil data sesi terbaru: ${fetchErr.message}`);
                                              return;
                                            }
                                            if (freshSess?.answers) latestAnswers = freshSess.answers;
                                          }

                                          const subjectQs = questions.filter((q: QuestionItem) => q.subjectId === subjectId);
                                          const objQs = subjectQs.filter((q: QuestionItem) => q.question_type !== 'essay');
                                          const computedScore = objQs.length > 0 ? computeTotalSessionScore(objQs, latestAnswers) : 0;

                                          if (supabase) {
                                            const { error: updErr } = await supabase
                                              .from('exam_sessions')
                                              .update({ status: 'completed', score: computedScore, answers: latestAnswers })
                                              .eq('id', s.id);
                                            if (updErr) {
                                              setAdminAlert(`Gagal menyelesaikan paksa sesi: ${updErr.message}`);
                                              return;
                                            }
                                          }

                                          setExamSessions((prev: ExamSessionItem[]) =>
                                            prev.map((item) =>
                                              item.id === s.id
                                                ? { ...item, status: 'completed', score: computedScore, answers: latestAnswers }
                                                : item
                                            )
                                          );
                                          setAdminAlert(`Sesi ${s.name} berhasil diselesaikan paksa. Skor objektif terhitung: ${computedScore}.`);
                                        }
                                      });
                                    }}
                                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition"
                                  >
                                    Hitung & Selesaikan Paksa
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdminConfirm({
                                      message: `Reset sesi login untuk ${s.name} (${s.nis})? Data pengerjaan saat ini akan dihapus sehingga siswa dapat login kembali dari awal.`,
                                      action: async () => {
                                        if (supabase) {
                                          const { error } = await supabase.from('exam_sessions').delete().eq('id', s.id);
                                          if (error) { setAdminAlert(`Gagal mereset sesi: ${error.message}`); return; }
                                        }
                                        setExamSessions((prev: ExamSessionItem[]) => prev.filter((item) => item.id !== s.id));
                                        setAdminAlert(`Sesi ujian ${s.name} berhasil direset.`);
                                      }
                                    });
                                  }}
                                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-xs font-bold transition"
                                >
                                  Reset Login
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 7: KOREKSI NILAI */}
        {activeTab === 'koreksi' && (() => {
          const finishedSessions = examSessions
            .filter((s: ExamSessionItem) => {
              if (!visibleExamIds.includes(s.examId)) return false;
              if (selectedKoreksiExamId && s.examId !== selectedKoreksiExamId) return false;
              if (!['completed', 'locked'].includes(s.status)) return false;
              if (selectedKoreksiClassFilter !== 'ALL' && s.className !== selectedKoreksiClassFilter) return false;
              return true;
            })
            .map((sess: ExamSessionItem) => ({ sess, detail: getSessionGradingDetail(sess) }))
            .filter(({ detail }: any) => {
              if (selectedKoreksiStatusFilter === 'GRADED') return detail.isFullyGraded;
              if (selectedKoreksiStatusFilter === 'UNGRADED') return !detail.isFullyGraded;
              return true;
            })
            .sort((a: any, b: any) => a.sess.className.localeCompare(b.sess.className) || a.sess.name.localeCompare(b.sess.name));

          return (
            <div className="max-w-6xl mx-auto animate-in fade-in duration-300">
              <div className="flex flex-wrap justify-between items-end gap-4 mb-6">
                <div>
                  <h2 className="text-3xl font-extrabold text-slate-800">Koreksi Nilai & Esai</h2>
                  <p className="text-slate-500 mt-1 font-medium">Periksa jawaban uraian siswa, konfirmasi nilai akhir, dan ekspor hasil koreksi ke Excel</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportKoreksi100(selectedKoreksiExamId)}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition flex items-center text-sm"
                >
                  <Download size={18} className="mr-2" /> Unduh Hasil Koreksi (100% Terinput)
                </button>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm mb-6 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Paket Ujian</label>
                  <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none" value={selectedKoreksiExamId} onChange={(e) => setSelectedKoreksiExamId(e.target.value)}>
                    {visibleExams.map((ex: ExamItem) => {
                      const sub = subjects.find((s: SubjectItem) => s.id === ex.subjectId);
                      return <option key={ex.id} value={ex.id}>{ex.title} ({sub?.name || 'Mapel'})</option>;
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Filter Kelas</label>
                  <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none" value={selectedKoreksiClassFilter} onChange={(e) => setSelectedKoreksiClassFilter(e.target.value)}>
                    <option value="ALL">Semua Kelas</option>
                    {classes.map((c: ClassItem) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Status Input Nilai</label>
                  <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm text-slate-700 outline-none" value={selectedKoreksiStatusFilter} onChange={(e) => setSelectedKoreksiStatusFilter(e.target.value as any)}>
                    <option value="ALL">Semua Peserta Selesai</option>
                    <option value="UNGRADED">Belum Selesai Dikoreksi</option>
                    <option value="GRADED">100% Terinput</option>
                  </select>
                </div>
              </div>

              <div className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-600">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-4 font-bold">NIS</th>
                        <th className="px-6 py-4 font-bold">Nama Siswa</th>
                        <th className="px-6 py-4 font-bold">Kelas</th>
                        <th className="px-6 py-4 font-bold text-center">Skor Otomatis</th>
                        <th className="px-6 py-4 font-bold text-center">Progres Esai</th>
                        <th className="px-6 py-4 font-bold text-center">Nilai Akhir</th>
                        <th className="px-6 py-4 font-bold text-center">Status</th>
                        <th className="px-6 py-4 font-bold text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {!finishedSessions.length ? (
                        <tr><td colSpan={8} className="px-6 py-10 text-center text-slate-500 font-medium">Belum ada peserta ujian yang selesai dikerjakan pada filter ini.</td></tr>
                      ) : finishedSessions.map(({ sess, detail }: any) => (
                        <tr key={sess.id} className="hover:bg-slate-50 transition">
                          <td className="px-6 py-4 font-mono font-bold text-slate-800">{sess.nis}</td>
                          <td className="px-6 py-4 font-bold text-slate-800">{sess.name}</td>
                          <td className="px-6 py-4"><span className="bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-lg font-bold text-xs">{sess.className}</span></td>
                          <td className="px-6 py-4 text-center font-bold">{detail.pgScore ?? '-'}</td>
                          <td className="px-6 py-4 text-center font-semibold">
                            {detail.essayQuestions.length > 0 ? `${detail.gradedEssayCount}/${detail.essayQuestions.length} Soal` : 'Tanpa Esai'}
                          </td>
                          <td className="px-6 py-4 text-center font-extrabold text-indigo-600 text-base">{sess.score}</td>
                          <td className="px-6 py-4 text-center">
                            <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${detail.isFullyGraded ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                              {detail.isFullyGraded ? '100% Terinput' : 'Perlu Koreksi'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                const existingScores = sess.answers?.__essay_scores || {};
                                const draft: Record<string, string> = {};
                                detail.essayQuestions.forEach((eq: QuestionItem) => {
                                  draft[eq.id] = existingScores[eq.id] !== undefined ? String(existingScores[eq.id]) : '';
                                });
                                setEssayScoreInputs(draft);
                                setGradingSession(sess);
                              }}
                              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-2xs"
                            >
                              Koreksi Jawaban
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 8: REKAP NILAI */}
        {activeTab === 'rekap' && (() => {
          const targetClasses = selectedRekapClassId === 'ALL' ? classes : classes.filter((c: ClassItem) => c.id === selectedRekapClassId);
          return (
            <div className="max-w-6xl mx-auto animate-in fade-in duration-300">
              <div className="flex flex-wrap justify-between items-end gap-4 mb-6">
                <div>
                  <h2 className="text-3xl font-extrabold text-slate-800">Rekap Nilai Ujian</h2>
                  <p className="text-slate-500 mt-1 font-medium">Leger nilai gabungan seluruh mata pelajaran per kelas dan unduh format Microsoft Excel</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <select className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 outline-none text-sm" value={selectedRekapClassId} onChange={(e) => setSelectedRekapClassId(e.target.value)}>
                    <option value="ALL">Semua Kelas</option>
                    {classes.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDownloadRekapPerKelas(selectedRekapClassId)}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition flex items-center text-sm"
                  >
                    <Download size={18} className="mr-2" /> Unduh Rekap Excel
                  </button>
                </div>
              </div>

              <div className="space-y-8">
                {!targetClasses.length ? (
                  <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center text-slate-500 font-medium">Belum ada data kelas tersedia.</div>
                ) : targetClasses.map((cls: ClassItem) => {
                  const { classSubjects, rows, subjectAverages } = getClassRecapMatrix(cls);
                  return (
                    <div key={cls.id} className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
                      <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                        <h3 className="font-extrabold text-lg text-slate-800">Kelas {cls.name}</h3>
                        <span className="text-xs font-bold bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full">{rows.length} Siswa • {classSubjects.length} Mapel</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-slate-600">
                          <thead className="bg-white border-b border-slate-200">
                            <tr>
                              <th className="px-4 py-3 font-bold w-12 text-center">No</th>
                              <th className="px-4 py-3 font-bold">NIS</th>
                              <th className="px-4 py-3 font-bold">Nama Siswa</th>
                              {classSubjects.map((sub: SubjectItem) => (
                                <th key={sub.id} className="px-4 py-3 font-bold text-center">{sub.code}</th>
                              ))}
                              <th className="px-4 py-3 font-bold text-center bg-slate-50">Total</th>
                              <th className="px-4 py-3 font-bold text-center bg-slate-50">Rata-rata</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {!rows.length ? (
                              <tr><td colSpan={5 + classSubjects.length} className="px-6 py-8 text-center text-slate-500 font-medium">Belum ada data siswa di kelas ini.</td></tr>
                            ) : rows.map((r) => (
                              <tr key={r.nis} className="hover:bg-slate-50 transition">
                                <td className="px-4 py-3 text-center font-semibold">{r.no}</td>
                                <td className="px-4 py-3 font-mono font-bold text-slate-800">{r.nis}</td>
                                <td className="px-4 py-3 font-bold text-slate-800">{r.name}</td>
                                {classSubjects.map((sub: SubjectItem) => (
                                  <td key={sub.id} className="px-4 py-3 text-center font-semibold">{r.scoresBySubject[sub.id] ?? '-'}</td>
                                ))}
                                <td className="px-4 py-3 text-center font-extrabold bg-slate-50/70">{r.total}</td>
                                <td className="px-4 py-3 text-center font-extrabold text-indigo-600 bg-slate-50/70">{r.average}</td>
                              </tr>
                            ))}
                          </tbody>
                          {rows.length > 0 && (
                            <tfoot className="bg-emerald-50/70 border-t border-emerald-200 font-extrabold text-emerald-900">
                              <tr>
                                <td colSpan={3} className="px-4 py-3 text-right">Rata-rata Kelas:</td>
                                {classSubjects.map((sub: SubjectItem) => (
                                  <td key={sub.id} className="px-4 py-3 text-center">{subjectAverages[sub.id]}</td>
                                ))}
                                <td colSpan={2} className="px-4 py-3" />
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* MODALS */}
        <Modal title={`${classForm.id ? 'Edit' : 'Tambah'} Data Kelas`} isOpen={modals.class} onClose={() => toggleModal('class', false)}>
          <form onSubmit={saveClass} className="space-y-4">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama Kelas</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={classForm.name} onChange={e => setClassForm({ ...classForm, name: e.target.value })} placeholder="Contoh: X TKJ 1" /></div>
            <button type="submit" disabled={saving} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Kelas'}</button>
          </form>
        </Modal>

        <Modal title={`${studentForm.oldNis ? 'Edit' : 'Tambah'} Data Siswa`} isOpen={modals.student} onClose={() => toggleModal('student', false)}>
          <form onSubmit={saveStudent} className="space-y-4">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">NIS / Nomor Peserta</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-mono" value={studentForm.nis} onChange={e => setStudentForm({ ...studentForm, nis: e.target.value })} placeholder="Contoh: 2026001" /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={studentForm.name} onChange={e => setStudentForm({ ...studentForm, name: e.target.value })} placeholder="Nama Lengkap Siswa" /></div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kelas</label>
              <select required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={studentForm.classId} onChange={e => setStudentForm({ ...studentForm, classId: e.target.value })}>
                <option value="">-- Pilih Kelas --</option>
                {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <button type="submit" disabled={saving} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Data Siswa'}</button>
          </form>
        </Modal>

        <Modal title={`${teacherForm.id ? 'Edit' : 'Tambah'} Akun Guru`} isOpen={modals.teacher} onClose={() => toggleModal('teacher', false)}>
          <form onSubmit={saveTeacher} className="space-y-4">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap & Gelar</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={teacherForm.name} onChange={e => setTeacherForm({ ...teacherForm, name: e.target.value })} placeholder="Contoh: Budi Santoso, S.Pd." /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Username</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={teacherForm.username} onChange={e => setTeacherForm({ ...teacherForm, username: e.target.value })} placeholder="guru1" /></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Password</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={teacherForm.password} onChange={e => setTeacherForm({ ...teacherForm, password: e.target.value })} placeholder="••••••" /></div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">Mata Pelajaran yang Diampu:</label>
              <div className="max-h-44 overflow-y-auto space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                {subjects.map((sub: SubjectItem) => {
                  const cls = classes.find((c: ClassItem) => c.id === sub.class_id);
                  const checked = teacherForm.subjectIds.includes(sub.id);
                  return (
                    <label key={sub.id} className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setTeacherForm((p) => ({
                          ...p,
                          subjectIds: checked ? p.subjectIds.filter((id) => id !== sub.id) : [...p.subjectIds, sub.id]
                        }))}
                        className="w-4 h-4 rounded text-indigo-600"
                      />
                      <span>{sub.name} ({sub.code}{cls ? ` - ${cls.name}` : ''})</span>
                    </label>
                  );
                })}
                {!subjects.length && <p className="text-xs text-slate-400 italic">Belum ada mata pelajaran tersedia.</p>}
              </div>
            </div>
            <button type="submit" disabled={saving} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Akun Guru'}</button>
          </form>
        </Modal>

        <Modal title="Pengaturan Cetak Kartu Peserta" isOpen={modals.printCard} onClose={() => toggleModal('printCard', false)}>
          <form onSubmit={handleConfirmPrintCards} className="space-y-4">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Judul Ujian pada Kartu</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={cardPrintForm.examTitle} onChange={e => setCardPrintForm({ ...cardPrintForm, examTitle: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Tahun Pelajaran</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={cardPrintForm.academicYear} onChange={e => setCardPrintForm({ ...cardPrintForm, academicYear: e.target.value })} /></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Ruang Ujian</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={cardPrintForm.room} onChange={e => setCardPrintForm({ ...cardPrintForm, room: e.target.value })} /></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Sesi</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={cardPrintForm.session} onChange={e => setCardPrintForm({ ...cardPrintForm, session: e.target.value })} /></div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => toggleModal('printCard', false)} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition">Batal</button>
              <button type="submit" className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-md transition flex items-center">
                <Printer size={16} className="mr-2" /> Cetak {cardPrintForm.targetStudents.length} Kartu
              </button>
            </div>
          </form>
        </Modal>

        <Modal title={`${subjectForm.id ? 'Edit' : 'Tambah'} Mata Pelajaran`} isOpen={modals.subject} onClose={() => toggleModal('subject', false)}>
          <form onSubmit={saveSubject} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Kelas</label>
              <select className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium" value={subjectForm.class_id} onChange={e => setSubjectForm({ ...subjectForm, class_id: e.target.value })}>
                <option value="">-- Umum / Semua Kelas --</option>
                {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Kode Mapel</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none uppercase" value={subjectForm.code} onChange={e => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })} placeholder="Contoh: MTK" /></div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama Mata Pelajaran</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={subjectForm.name} onChange={e => setSubjectForm({ ...subjectForm, name: e.target.value })} placeholder="Contoh: Matematika" /></div>
            <button type="submit" disabled={saving} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Mapel'}</button>
          </form>
        </Modal>

        <Modal title={`${examForm.id ? 'Edit' : 'Buat'} Jadwal & Paket Ujian`} isOpen={modals.exam} onClose={() => toggleModal('exam', false)}>
          <form onSubmit={saveExam} className="space-y-4">
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Nama Ujian</label><input required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={examForm.title} onChange={e => setExamForm({ ...examForm, title: e.target.value })} placeholder="Contoh: Sumatif Akhir Semester" /></div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mata Pelajaran</label>
              <select required className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={examForm.subjectId} onChange={e => setExamForm({ ...examForm, subjectId: e.target.value })}>
                <option value="" disabled>-- Pilih Mata Pelajaran --</option>
                {visibleSubjects.map((s: any) => { const sClass = classes.find((c: any) => c.id === s.class_id); return <option key={s.id} value={s.id}>{s.name} ({s.code}{sClass ? ` - ${sClass.name}` : ''})</option>; })}
              </select>
            </div>
            <div className="flex gap-4">
              <div className="flex-1"><label className="block text-xs font-bold text-slate-700 mb-1">Token Login (6 Huruf)</label><input required maxLength={6} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none uppercase font-mono tracking-widest font-bold" value={examForm.token} onChange={e => setExamForm({ ...examForm, token: e.target.value.toUpperCase() })} placeholder="XYZ123" /></div>
              <div className="flex-1"><label className="block text-xs font-bold text-slate-700 mb-1">Durasi Pengerjaan (Menit)</label><input required type="number" min="1" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" value={examForm.duration} onChange={e => setExamForm({ ...examForm, duration: Number(e.target.value) })} /></div>
            </div>
            <div className="p-4 bg-indigo-50/70 border border-indigo-100 rounded-2xl space-y-3">
              <p className="text-xs font-extrabold text-indigo-900 uppercase tracking-wide flex items-center"><Calendar size={14} className="mr-1.5 text-indigo-600" /> Pengaturan Jadwal Pelaksanaan Ujian</p>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Ujian</label><input required type="date" className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none font-medium text-slate-800" value={examForm.date} onChange={e => setExamForm({ ...examForm, date: e.target.value })} /></div>
              <div className="flex gap-3">
                <div className="flex-1"><label className="block text-xs font-bold text-slate-700 mb-1">Jam Mulai</label><input required type="time" className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none font-medium text-slate-800" value={examForm.start_time} onChange={e => setExamForm({ ...examForm, start_time: e.target.value })} /></div>
                <div className="flex-1"><label className="block text-xs font-bold text-slate-700 mb-1">Jam Selesai</label><input required type="time" className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none font-medium text-slate-800" value={examForm.end_time} onChange={e => setExamForm({ ...examForm, end_time: e.target.value })} /></div>
              </div>
            </div>
            <button type="submit" disabled={saving} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Jadwal Ujian'}</button>
          </form>
        </Modal>

        {/* MODAL TAMBAH WAKTU UJIAN PER MAPEL */}
        <Modal
          title="Tambah Waktu Ujian per Mapel"
          isOpen={modals.addTime}
          onClose={() => toggleModal('addTime', false)}
          maxWidth="max-w-lg"
        >
          {(() => {
            const targetExam = exams.find((ex: ExamItem) => ex.id === addTimeForm.examId);
            const targetSub = subjects.find((s: SubjectItem) => s.id === targetExam?.subjectId);
            const targetClass = classes.find((c: ClassItem) => c.id === targetSub?.class_id);
            const extraMins = Math.max(0, Number(addTimeForm.extraMinutes) || 0);
            const newDuration = (targetExam?.duration_minutes || 0) + extraMins;
            const currentEndShort = targetExam?.end_time ? targetExam.end_time.substring(0, 5) : '';
            const previewNewEnd = currentEndShort ? addMinutesToTimeString(currentEndShort, extraMins) : '';

            return (
              <form onSubmit={handleAddExamTime} className="space-y-4">
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-md uppercase">
                      {targetSub?.name || 'Mata Pelajaran'}
                    </span>
                    {targetClass && (
                      <span className="text-xs font-bold bg-white text-slate-700 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                        {targetClass.name}
                      </span>
                    )}
                  </div>
                  <h4 className="font-extrabold text-base text-slate-800 pt-1">{targetExam?.title}</h4>
                  <p className="text-xs text-slate-600 font-medium">
                    Durasi Saat Ini: <strong className="text-slate-800">{targetExam?.duration_minutes} Menit</strong>
                    {currentEndShort && (
                      <> • Jam Selesai Saat Ini: <strong className="text-slate-800">{currentEndShort} WIB</strong></>
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wide">
                    Pilih Cepat Tambahan Waktu (Menit)
                  </label>
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {[10, 15, 30, 45].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAddTimeForm((p) => ({ ...p, extraMinutes: preset }))}
                        className={`py-2 rounded-xl font-extrabold text-xs border transition ${
                          Number(addTimeForm.extraMinutes) === preset
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        +{preset} Menit
                      </button>
                    ))}
                  </div>

                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Atau Masukkan Jumlah Menit Tambahan
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={240}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-extrabold text-slate-800 focus:border-emerald-500 focus:bg-white"
                    value={addTimeForm.extraMinutes}
                    onChange={(e) => setAddTimeForm((p) => ({ ...p, extraMinutes: Number(e.target.value) }))}
                  />
                </div>

                {currentEndShort && (
                  <label className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={addTimeForm.extendEndTime}
                      onChange={(e) => setAddTimeForm((p) => ({ ...p, extendEndTime: e.target.checked }))}
                      className="w-4 h-4 mt-0.5 text-emerald-600 rounded"
                    />
                    <div className="text-xs text-slate-700 leading-relaxed">
                      <span className="font-extrabold block text-slate-800">
                        Perpanjang juga batas Jam Selesai jadwal ({currentEndShort} → {previewNewEnd} WIB)
                      </span>
                      <span className="text-slate-500">
                        Disarankan tetap dicentang agar siswa yang terlambat login tetap bisa memanfaatkan tambahan waktu penuh.
                      </span>
                    </div>
                  </label>
                )}

                <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-2xl text-xs text-indigo-900 space-y-1">
                  <p className="font-extrabold">Ringkasan Perubahan Waktu:</p>
                  <p>
                    • Durasi Ujian: <strong>{targetExam?.duration_minutes} Menit</strong> → <strong className="text-emerald-700">{newDuration} Menit (+{extraMins} Menit)</strong>
                  </p>
                  {currentEndShort && (
                    <p>
                      • Batas Jam Selesai: <strong>{currentEndShort} WIB</strong> →{' '}
                      <strong className="text-emerald-700">
                        {addTimeForm.extendEndTime ? `${previewNewEnd} WIB` : `${currentEndShort} WIB (Tidak diubah)`}
                      </strong>
                    </p>
                  )}
                  <p className="text-[11px] text-indigo-700 pt-1">
                    Timer siswa yang sedang aktif mengerjakan mata pelajaran ini akan otomatis bertambah secara realtime tanpa perlu refresh halaman.
                  </p>
                </div>

                <div className="flex justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleModal('addTime', false)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving || extraMins < 1}
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md transition disabled:opacity-60 flex items-center gap-2"
                  >
                    <Clock size={16} />
                    <span>{saving ? 'Menyimpan...' : `Terapkan +${extraMins} Menit`}</span>
                  </button>
                </div>
              </form>
            );
          })()}
        </Modal>

        {/* MODAL ATUR BOBOT SOAL PER TIPE */}
        <Modal
          title={`Atur Persentase Bobot Soal — ${activeSubject?.name || 'Mata Pelajaran'}`}
          isOpen={modals.weight}
          onClose={() => toggleModal('weight', false)}
          maxWidth="max-w-xl"
        >
          {(() => {
            const subjectQs = questions.filter((q: QuestionItem) => q.subjectId === selectedSubjectId);
            const activePctTotal = QUESTION_TYPES_LIST.reduce((acc, item) => {
              const count = subjectQs.filter((q: QuestionItem) => q.question_type === item.type).length;
              if (!count) return acc;
              const val = Number(typeWeightsForm[item.type]);
              return acc + (isNaN(val) ? 0 : val);
            }, 0);
            const roundedTotal = Math.round(activePctTotal * 100) / 100;
            const isExact100 = Math.abs(roundedTotal - 100) <= 0.01;

            return (
              <form onSubmit={saveTypeWeights} className="space-y-4">
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-2xl text-xs text-indigo-900 leading-relaxed">
                  <strong>Aturan Persentase Bobot:</strong> Tentukan porsi persentase nilai untuk setiap tipe soal sehingga total keseluruhan untuk tipe soal yang tersedia berjumlah <strong>100%</strong>. Persentase tiap tipe akan dibagi rata otomatis ke seluruh butir soal pada tipe tersebut.
                </div>

                {!subjectQs.length ? (
                  <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-sm text-slate-500 font-medium">
                    Belum ada soal pada mata pelajaran ini. Silakan tambahkan soal terlebih dahulu.
                  </div>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      {QUESTION_TYPES_LIST.map((item) => {
                        const count = subjectQs.filter((q: QuestionItem) => q.question_type === item.type).length;
                        const pctVal = Number(typeWeightsForm[item.type]) || 0;
                        const perQuestionShare = count > 0 ? Math.round((pctVal / count) * 100) / 100 : 0;

                        return (
                          <div key={item.type} className={`flex items-center justify-between gap-4 p-3.5 rounded-2xl border ${count > 0 ? 'bg-slate-50 border-slate-200' : 'bg-slate-50/40 border-slate-100 opacity-60'}`}>
                            <div>
                              <p className="font-extrabold text-sm text-slate-800">{item.label}</p>
                              <p className="text-xs text-slate-500 font-medium">
                                {count > 0
                                  ? `${count} soal tersedia • Bobot per soal: ${perQuestionShare}%`
                                  : 'Tidak ada soal tipe ini (otomatis 0%)'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max="100"
                                disabled={count === 0}
                                required={count > 0}
                                className="w-24 p-2.5 bg-white border border-slate-200 rounded-xl text-center font-extrabold text-slate-800 outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-400"
                                value={count === 0 ? '0' : (typeWeightsForm[item.type] ?? '')}
                                onChange={(e) => setTypeWeightsForm((prev) => ({ ...prev, [item.type]: e.target.value }))}
                              />
                              <span className="text-xs font-extrabold text-slate-600">%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className={`p-3.5 rounded-2xl border flex items-center justify-between ${isExact100 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                      <span className="text-xs font-extrabold uppercase tracking-wide">Total Persentase Bobot Aktif:</span>
                      <span className="text-base font-extrabold">{roundedTotal}% / 100%</span>
                    </div>
                  </>
                )}

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => toggleModal('weight', false)} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition">Batal</button>
                  {subjectQs.length > 0 && (
                    <button
                      type="submit"
                      disabled={saving || !isExact100}
                      className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-md transition disabled:opacity-50"
                    >
                      {saving ? 'Menyimpan...' : 'Simpan & Hitung Ulang Nilai'}
                    </button>
                  )}
                </div>
              </form>
            );
          })()}
        </Modal>

        {/* MODAL TAMBAH / EDIT SOAL */}
        <Modal title={`${questionForm.id ? 'Edit' : 'Tambah'} Butir Soal`} isOpen={modals.question} onClose={() => toggleModal('question', false)} maxWidth="max-w-3xl">
          <form onSubmit={saveQuestion} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Tipe Soal</label>
                <select
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium"
                  value={questionForm.question_type}
                  onChange={e => {
                    const nextType = e.target.value as QuestionType;
                    setQuestionForm({
                      ...questionForm,
                      question_type: nextType,
                      weight: getSubjectDefaultWeightForType(selectedSubjectId, nextType)
                    });
                  }}
                >
                  <option value="multiple_choice">Pilihan Ganda (Satu Jawaban Benar)</option>
                  <option value="complex_multiple_choice">Pilihan Ganda Kompleks (Banyak Jawaban Benar)</option>
                  <option value="matching">Menjodohkan (Pasangkan Kiri & Kanan)</option>
                  <option value="short_answer">Jawaban Singkat</option>
                  <option value="essay">Esai / Uraian (Koreksi Manual Guru)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bobot Soal</label>
                <input
                  required
                  type="number"
                  step="any"
                  min="0.01"
                  className="w-full p-3 bg-amber-50/60 border border-amber-200 rounded-xl outline-none font-extrabold text-slate-800 focus:border-indigo-500"
                  value={questionForm.weight}
                  onChange={e => setQuestionForm({ ...questionForm, weight: Number(e.target.value) })}
                />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-bold text-slate-700">Pertanyaan</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => setShowMathPalette((p) => !p)} className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border transition ${showMathPalette ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'}`}>
                    <SigmaIcon size={14} /> Simbol Matematika
                  </button>
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); handleWrapTag('sup', true); }} title="Sisipkan Pangkat Pecahan (contoh: 2^(1/2))" className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 border border-slate-200 transition">
                    x<sup className="text-[10px]">a/b</sup> Pangkat Pecahan
                  </button>
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); handleWrapTag('u'); }} title="Garis Bawah Teks" className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 border border-slate-200 transition">
                    <span className="underline underline-offset-2">U</span> Garis Bawah
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer transition">
                    <ImageIcon size={14} /> {isProcessingImage ? 'Memproses...' : 'Upload Gambar'}
                    <input type="file" accept="image/*" disabled={isProcessingImage} className="hidden" onChange={(e) => handleImageUpload(e, (url) => setQuestionForm((p) => ({ ...p, question_images: [...p.question_images, url] })), 800, 0.82)} />
                  </label>
                  <button type="button" onClick={() => setShowImageUrlInput((p) => !p)} className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition">
                    + Link Gambar
                  </button>
                </div>
              </div>

              {showMathPalette && (
                <div className="mb-2.5 p-3 bg-slate-50 border border-indigo-200 rounded-2xl space-y-2.5 animate-in fade-in duration-150">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {MATH_SYMBOL_GROUPS.map((grp, idx) => (
                        <button key={grp.label} type="button" onClick={() => setActiveMathGroupIdx(idx)} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${activeMathGroupIdx === idx ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'}`}>{grp.label}</button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); handleWrapTag('sup', true); }} className="px-2 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100">x<sup>a/b</sup> Pangkat Pecahan</button>
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); handleWrapTag('sup'); }} className="px-2 py-1 rounded-md bg-white border border-slate-200 text-xs font-extrabold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">x<sup>n</sup> Pangkat</button>
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); handleWrapTag('sub'); }} className="px-2 py-1 rounded-md bg-white border border-slate-200 text-xs font-extrabold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700">x<sub>n</sub> Indeks</button>
                      <button type="button" onMouseDown={(e) => { e.preventDefault(); handleWrapTag('u'); }} className="px-2 py-1 rounded-md bg-white border border-slate-200 text-xs font-extrabold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"><span className="underline underline-offset-2">U</span> Garis Bawah</button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {MATH_SYMBOL_GROUPS[activeMathGroupIdx].symbols.map((sym) => (
                      <button key={sym} type="button" onMouseDown={(e) => { e.preventDefault(); handleInsertSymbol(sym); }} className="min-w-[34px] h-8 px-2 bg-white hover:bg-indigo-600 hover:text-white text-slate-800 border border-slate-200 rounded-lg font-bold text-sm transition shadow-2xs">{sym}</button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">Klik pada kolom <strong>Pertanyaan</strong> atau <strong>Opsi Jawaban</strong> terlebih dahulu, lalu klik simbol di atas untuk menyisipkan pada posisi kursor.</p>
                </div>
              )}

              {showImageUrlInput && (
                <div className="mb-2.5 flex gap-2">
                  <input type="url" placeholder="Tempel URL gambar (https://...) lalu klik Tambahkan" className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-indigo-500" value={imageUrlDraft} onChange={(e) => setImageUrlDraft(e.target.value)} />
                  <button type="button" onClick={() => { if (!imageUrlDraft.trim()) return; setQuestionForm((p) => ({ ...p, question_images: [...p.question_images, imageUrlDraft.trim()] })); setImageUrlDraft(''); setShowImageUrlInput(false); }} className="px-3.5 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700">Tambahkan</button>
                </div>
              )}

              <textarea ref={questionTextareaRef} data-field="question_text" onFocus={(e) => { lastFocusedFieldRef.current = e.currentTarget; }} rows={4} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium leading-relaxed focus:bg-white focus:border-indigo-500" value={questionForm.question_text} onChange={e => setQuestionForm({ ...questionForm, question_text: e.target.value })} placeholder="Tulis pertanyaan soal di sini... (Bisa menyisipkan simbol matematika, pangkat, garis bawah <u>teks</u>, atau gambar)" />

              {questionForm.question_images.length > 0 && (
                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {questionForm.question_images.map((imgSrc, imgIdx) => (
                    <div key={imgIdx} className="relative group border border-slate-200 rounded-xl p-2 bg-slate-50">
                      <img src={imgSrc} alt={`Lampiran ${imgIdx + 1}`} className="w-full h-28 object-contain rounded-lg bg-white" />
                      <button type="button" onClick={() => setQuestionForm((p) => ({ ...p, question_images: p.question_images.filter((_, i) => i !== imgIdx) }))} className="mt-1.5 w-full py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-lg transition">Hapus Gambar</button>
                    </div>
                  ))}
                </div>
              )}

              {(/<(sup|sub|u)>|\^\(/.test(questionForm.question_text)) && (
                <div className="mt-2 p-3 bg-indigo-50/40 border border-indigo-100 rounded-xl">
                  <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-wider block mb-1">Pratinjau Format Teks Soal:</span>
                  <div className="text-sm font-medium text-slate-800 whitespace-pre-wrap leading-loose [&_sup]:text-xs [&_sub]:text-xs [&_u]:underline [&_u]:underline-offset-[6px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(questionForm.question_text) }} />
                </div>
              )}
            </div>

            {(questionForm.question_type === 'multiple_choice' || questionForm.question_type === 'complex_multiple_choice') && (
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700">{questionForm.question_type === 'multiple_choice' ? 'Opsi Pilihan Ganda & Kunci Jawaban Benar (Pilih 1)' : 'Opsi Pilihan Ganda Kompleks & Kunci Jawaban Benar (Centang 1 atau lebih)'}</label>
                {[0, 1, 2, 3, 4].map((idx) => {
                  const optText = questionForm.options[idx] || '';
                  const optImg = questionForm.option_images[idx] || '';
                  const fullVal = buildOptionHtml(optText, optImg);
                  const isChecked = questionForm.question_type === 'multiple_choice' ? Boolean(fullVal) && questionForm.correct === fullVal : Boolean(fullVal) && questionForm.correctMultiple.includes(fullVal);

                  return (
                    <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                      <div className="flex items-center gap-3">
                        <input
                          type={questionForm.question_type === 'multiple_choice' ? 'radio' : 'checkbox'}
                          name="correct_opt"
                          checked={isChecked}
                          disabled={!fullVal}
                          onChange={() => {
                            if (!fullVal) return;
                            if (questionForm.question_type === 'multiple_choice') setQuestionForm({ ...questionForm, correct: fullVal });
                            else setQuestionForm({ ...questionForm, correctMultiple: isChecked ? questionForm.correctMultiple.filter((c) => c !== fullVal) : [...questionForm.correctMultiple, fullVal] });
                          }}
                          className={`w-4 h-4 text-indigo-600 shrink-0 ${questionForm.question_type === 'complex_multiple_choice' ? 'rounded' : ''}`}
                        />
                        <span className="font-bold text-slate-500 w-5">{String.fromCharCode(65 + idx)}.</span>
                        <input data-field={`option_${idx}`} onFocus={(e) => { lastFocusedFieldRef.current = e.currentTarget; }} placeholder={`Teks pilihan ${String.fromCharCode(65 + idx)} (opsional jika memakai gambar)`} className="flex-1 p-2.5 bg-white border border-slate-200 rounded-xl outline-none text-sm font-medium focus:border-indigo-500" value={optText} onChange={e => updateOptionField(idx, e.target.value, optImg)} />
                        <label title="Lampirkan gambar pada opsi ini" className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer shrink-0 transition">
                          <ImageIcon size={14} /> <span className="hidden sm:inline">{optImg ? 'Ganti' : 'Gambar'}</span>
                          <input type="file" accept="image/*" disabled={isProcessingImage} className="hidden" onChange={(e) => handleImageUpload(e, (url) => updateOptionField(idx, optText, url))} />
                        </label>
                      </div>
                      {optImg && (
                        <div className="pl-11 flex items-center gap-3">
                          <img src={optImg} alt={`Gambar Opsi ${String.fromCharCode(65 + idx)}`} className="h-20 w-auto object-contain rounded-lg border border-slate-200 bg-white p-1" />
                          <button type="button" onClick={() => updateOptionField(idx, optText, '')} className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-lg transition">Hapus Gambar</button>
                        </div>
                      )}
                      {/<(sup|sub|u)>|\^\(/.test(optText) && (
                        <div className="pl-11">
                          <div className="px-2.5 py-1.5 bg-indigo-50/50 border border-indigo-100 rounded-lg text-xs font-semibold text-slate-800 leading-relaxed [&_sup]:text-[10px] [&_sub]:text-[10px] [&_u]:underline [&_u]:underline-offset-[5px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(optText) }} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {questionForm.question_type === 'matching' && (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-bold text-slate-700">Pasangan Pernyataan (Kiri) & Jawaban (Kanan) — mendukung teks, simbol & gambar</label>
                  <button type="button" onClick={() => setQuestionForm({ ...questionForm, pairs: [...questionForm.pairs, { left: '', leftImage: '', right: '', rightImage: '' }] })} className="text-xs font-bold text-indigo-600 hover:text-indigo-800">+ Tambah Baris</button>
                </div>
                {questionForm.pairs.map((pair, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-indigo-600">Pasangan #{idx + 1}</span>
                      {questionForm.pairs.length > 2 && <button type="button" onClick={() => setQuestionForm({ ...questionForm, pairs: questionForm.pairs.filter((_, i) => i !== idx) })} className="inline-flex items-center gap-1 text-xs font-bold text-red-500 hover:text-red-700"><Trash2 size={14} /> Hapus Baris</button>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(['left', 'right'] as const).map((side) => {
                        const imgKey = side === 'left' ? 'leftImage' : 'rightImage';
                        const sideText = pair[side];
                        const sideImg = pair[imgKey];
                        return (
                          <div key={side} className="space-y-1.5 bg-white p-2.5 rounded-xl border border-slate-200">
                            <span className="block text-[11px] font-bold text-slate-500 uppercase">{side === 'left' ? 'Pernyataan Kiri' : 'Pasangan Kanan'}</span>
                            <div className="flex items-center gap-2">
                              <input data-field={`pair_${side}_${idx}`} onFocus={(e) => { lastFocusedFieldRef.current = e.currentTarget; }} placeholder={`${side === 'left' ? 'Teks kiri' : 'Teks kanan'} ${idx + 1}`} className="flex-1 p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-sm font-medium focus:bg-white focus:border-indigo-500" value={sideText} onChange={e => { const updated = [...questionForm.pairs]; updated[idx] = { ...updated[idx], [side]: e.target.value }; setQuestionForm({ ...questionForm, pairs: updated }); }} />
                              <label title={`Lampirkan gambar ${side === 'left' ? 'pernyataan kiri' : 'pasangan kanan'}`} className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer shrink-0 transition">
                                <ImageIcon size={14} />
                                <input type="file" accept="image/*" disabled={isProcessingImage} className="hidden" onChange={(e) => handleImageUpload(e, (url) => { const updated = [...questionForm.pairs]; updated[idx] = { ...updated[idx], [imgKey]: url }; setQuestionForm({ ...questionForm, pairs: updated }); })} />
                              </label>
                            </div>
                            {sideImg && (
                              <div className="flex items-center gap-2 pt-1">
                                <img src={sideImg} alt={`Gambar ${side} ${idx + 1}`} className="h-16 w-auto object-contain rounded-lg border border-slate-200 p-0.5" />
                                <button type="button" onClick={() => { const updated = [...questionForm.pairs]; updated[idx] = { ...updated[idx], [imgKey]: '' }; setQuestionForm({ ...questionForm, pairs: updated }); }} className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-bold rounded-md">Hapus</button>
                              </div>
                            )}
                            {/<(sup|sub|u)>|\^\(/.test(sideText) && (
                              <div className="px-2 py-1 bg-indigo-50/50 border border-indigo-100 rounded-md text-xs font-semibold text-slate-800 leading-relaxed [&_sup]:text-[10px] [&_sub]:text-[10px] [&_u]:underline [&_u]:underline-offset-[4px]" dangerouslySetInnerHTML={{ __html: formatMathHtml(sideText) }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {questionForm.question_type === 'short_answer' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Kunci Jawaban Singkat (Tidak sensitif huruf besar/kecil)</label>
                <div className="flex items-center gap-2.5">
                  <input data-field="shortAnswer" onFocus={(e) => { lastFocusedFieldRef.current = e.currentTarget; }} placeholder="Contoh: Soekarno atau 45" className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-emerald-700" value={questionForm.shortAnswer} onChange={e => setQuestionForm({ ...questionForm, shortAnswer: e.target.value })} />
                  <label title="Lampirkan gambar pada kunci jawaban" className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer shrink-0 transition">
                    <ImageIcon size={15} /> <span>{questionForm.shortAnswerImage ? 'Ganti Gambar' : 'Gambar'}</span>
                    <input type="file" accept="image/*" disabled={isProcessingImage} className="hidden" onChange={(e) => handleImageUpload(e, (url) => setQuestionForm((p) => ({ ...p, shortAnswerImage: url })))} />
                  </label>
                </div>
                {questionForm.shortAnswerImage && (
                  <div className="flex items-center gap-3 pt-1">
                    <img src={questionForm.shortAnswerImage} alt="Gambar Jawaban Singkat" className="h-20 w-auto object-contain rounded-lg border border-slate-200 bg-white p-1" />
                    <button type="button" onClick={() => setQuestionForm((p) => ({ ...p, shortAnswerImage: '' }))} className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-lg transition">Hapus Gambar</button>
                  </div>
                )}
                {/<(sup|sub|u)>|\^\(/.test(questionForm.shortAnswer) && (
                  <div className="px-3 py-2 bg-indigo-50/50 border border-indigo-100 rounded-xl text-sm font-bold text-emerald-800 leading-relaxed [&_sup]:text-xs [&_sub]:text-xs [&_u]:underline [&_u]:underline-offset-[5px] [&_u]:decoration-2" dangerouslySetInnerHTML={{ __html: formatMathHtml(questionForm.shortAnswer) }} />
                )}
              </div>
            )}

            <button type="submit" disabled={saving || isProcessingImage} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Menyimpan...' : 'Simpan Soal'}</button>
          </form>
        </Modal>

        {/* MODAL KOREKSI JAWABAN SISWA */}
        <Modal title={`Koreksi Jawaban — ${gradingSession?.name || ''} (${gradingSession?.nis || ''})`} isOpen={!!gradingSession} onClose={() => setGradingSession(null)} maxWidth="max-w-3xl">
          {gradingSession && (() => {
            const detail = getSessionGradingDetail(gradingSession);
            return (
              <form onSubmit={saveGradingScores} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase">Kelas / Paket</p>
                    <p className="font-extrabold text-slate-800 text-sm">{gradingSession.className}</p>
                    <p className="text-xs text-slate-500">{detail.exam?.title}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase">Skor Soal Otomatis</p>
                    <p className="font-extrabold text-indigo-600 text-lg">{detail.pgScore !== null ? detail.pgScore : 'Tidak ada soal objektif'}</p>
                    <p className="text-xs text-slate-500">{detail.pgQuestions.length} butir objektif</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase">Soal Uraian / Esai</p>
                    <p className="font-extrabold text-emerald-700 text-lg">{detail.essayQuestions.length} Butir</p>
                    <p className="text-xs text-slate-500">Rentang nilai 0 - 100 per butir</p>
                  </div>
                </div>

                {!detail.essayQuestions.length ? (
                  <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-sm text-emerald-800 font-medium">
                    Paket ujian ini tidak memiliki soal esai. Klik tombol <strong>Konfirmasi & Simpan Nilai</strong> untuk menandai nilai siswa ini sebagai 100% Terinput (Nilai Akhir: <strong>{gradingSession.score}</strong>).
                  </div>
                ) : (
                  <div className="space-y-4">
                    {detail.essayQuestions.map((eq: QuestionItem, idx: number) => {
                      const studentAns = gradingSession.answers?.[eq.id];
                      return (
                        <div key={eq.id} className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3 shadow-2xs">
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-xs font-extrabold bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-lg">Soal Esai #{idx + 1} (Bobot: {getQuestionWeightValue(eq)})</span>
                          </div>
                          <div className="text-sm font-semibold text-slate-800 leading-relaxed" dangerouslySetInnerHTML={{ __html: formatMathHtml(eq.question_text) }} />
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                            <span className="block text-[10px] font-extrabold text-slate-400 uppercase mb-1">Jawaban Siswa:</span>
                            <p className="text-sm text-slate-800 whitespace-pre-wrap font-medium">{studentAns ? String(studentAns) : <em className="text-slate-400">(Siswa tidak mengisi jawaban)</em>}</p>
                          </div>
                          <div className="flex items-center justify-end gap-3 pt-1">
                            <label className="text-xs font-bold text-slate-700">Nilai Butir Ini (0 - 100):</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="any"
                              placeholder="0 - 100"
                              className="w-28 p-2.5 bg-amber-50/60 border border-amber-300 rounded-xl text-center font-extrabold text-slate-800 outline-none focus:border-indigo-500"
                              value={essayScoreInputs[eq.id] ?? ''}
                              onChange={(e) => setEssayScoreInputs((prev) => ({ ...prev, [eq.id]: e.target.value }))}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setGradingSession(null)} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition">Batal</button>
                  <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md transition disabled:opacity-60">
                    {saving ? 'Menyimpan...' : 'Konfirmasi & Simpan Nilai'}
                  </button>
                </div>
              </form>
            );
          })()}
        </Modal>

        {/* MODAL ALERT & CONFIRM */}
        <Modal title="Informasi" isOpen={!!adminAlert} onClose={() => setAdminAlert(null)}>
          <p className="mb-6 text-slate-700 font-medium leading-relaxed">{adminAlert}</p>
          <div className="flex justify-end"><button onClick={() => setAdminAlert(null)} className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition">Tutup</button></div>
        </Modal>

        <Modal title="Konfirmasi Tindakan" isOpen={!!adminConfirm} onClose={() => setAdminConfirm(null)}>
          <p className="mb-6 text-slate-700 font-medium leading-relaxed">{adminConfirm?.message}</p>
          <div className="flex justify-end gap-3">
            <button onClick={() => setAdminConfirm(null)} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200 transition">Batal</button>
            <button onClick={async () => { const act = adminConfirm?.action; setAdminConfirm(null); if (act) await act(); }} className="px-5 py-2.5 rounded-xl bg-red-600 text-white font-bold hover:bg-red-700 shadow-md transition">Ya, Lanjutkan</button>
          </div>
        </Modal>
      </main>
    </div>
  );
}