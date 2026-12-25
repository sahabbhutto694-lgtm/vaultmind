/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { canvas:'#F7F8FA', ink:'#111318', sub:'#5F6672', line:'#E6E8EC', cobalt:'#2563EB', emerald2:'#059669',
      night:'#0B0D12', surface:'#121620', elevated:'#181D2A' },
    fontFamily: { sans:['Inter','system-ui','-apple-system','Segoe UI','Roboto','sans-serif'],
      mono:['JetBrains Mono','ui-monospace','SFMono-Regular','Menlo','monospace'] },
    boxShadow: { soft:'0 1px 2px rgba(16,24,40,.05)' }
  } },
  plugins: []
};
