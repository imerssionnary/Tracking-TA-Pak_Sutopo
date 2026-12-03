'use client';

import { useApp } from '@/context/AppContext';
import StudentOverview from './StudentOverview';
import StudentProgress from './StudentProgress';

/** Daftar 10 mahasiswa → detail progres satu mahasiswa (dipakai Pak Topo & Coordinator) */
export default function MonitorView() {
  const { focus, selectStudent } = useApp();

  return focus.studentId ? (
    <StudentProgress studentId={focus.studentId} onBack={() => selectStudent(null)} />
  ) : (
    <StudentOverview />
  );
}
