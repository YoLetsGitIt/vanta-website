'use client';

import { useEffect, useState } from 'react';

// The pages are built ahead of time, so the year baked into them is the build's. A visitor's
// clock can already be in the next year (built in December, read in January), and rendering
// new Date() straight away made React throw away the page and draw it again. Show the build's
// year first, then today's once the page is running.
const BUILT_YEAR = Number(process.env.NEXT_PUBLIC_BUILD_YEAR) || new Date().getFullYear();

export default function CopyrightYear() {
  const [year, setYear] = useState(BUILT_YEAR);
  useEffect(() => { setYear(new Date().getFullYear()); }, []);
  return year;
}
