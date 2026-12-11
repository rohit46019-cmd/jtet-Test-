import re

with open("App.tsx", "r") as f:
    content = f.read()

# 1. Update Quiz Box Themes
old_themes = r"""                            const libThemes = \[
                              \{
                                bg: isDarkMode \? 'bg-slate-900/60' : 'bg-white',
                                border: isDarkMode \? 'border-slate-700' : 'border-black',
                              \},
                              \{
                                bg: isDarkMode \? 'bg-slate-900/60' : 'bg-white',
                                border: isDarkMode \? 'border-slate-700' : 'border-black',
                              \},
                              \{
                                bg: isDarkMode \? 'bg-slate-900/60' : 'bg-white',
                                border: isDarkMode \? 'border-slate-700' : 'border-black',
                              \},
                              \{
                                bg: isDarkMode \? 'bg-slate-900/60' : 'bg-white',
                                border: isDarkMode \? 'border-slate-700' : 'border-black',
                              \},
                              \{
                                bg: isDarkMode \? 'bg-slate-900/60' : 'bg-white',
                                border: isDarkMode \? 'border-slate-700' : 'border-black',
                              \}
                            \];"""

new_themes = r"""                            const libThemes = [
                              {
                                bg: isDarkMode ? 'bg-indigo-950/30 shadow-indigo-900/20' : 'bg-indigo-50 shadow-indigo-200/50',
                                border: isDarkMode ? 'border-indigo-800/50' : 'border-indigo-200',
                              },
                              {
                                bg: isDarkMode ? 'bg-emerald-950/30 shadow-emerald-900/20' : 'bg-emerald-50 shadow-emerald-200/50',
                                border: isDarkMode ? 'border-emerald-800/50' : 'border-emerald-200',
                              },
                              {
                                bg: isDarkMode ? 'bg-rose-950/30 shadow-rose-900/20' : 'bg-rose-50 shadow-rose-200/50',
                                border: isDarkMode ? 'border-rose-800/50' : 'border-rose-200',
                              },
                              {
                                bg: isDarkMode ? 'bg-amber-950/30 shadow-amber-900/20' : 'bg-amber-50 shadow-amber-200/50',
                                border: isDarkMode ? 'border-amber-800/50' : 'border-amber-200',
                              },
                              {
                                bg: isDarkMode ? 'bg-violet-950/30 shadow-violet-900/20' : 'bg-violet-50 shadow-violet-200/50',
                                border: isDarkMode ? 'border-violet-800/50' : 'border-violet-200',
                              }
                            ];"""

content = re.sub(old_themes, new_themes, content)

# Also fix the outer themes array in the main library (not just folder view)
old_main_themes = r"""                        const libThemes = \[
                          \{
                            bg: isDarkMode \? 'bg-slate-900/40 hover:bg-slate-800/60' : 'bg-white border-black',
                            border: 'border-black hover:border-black/70',
                          \},
                          \{
                            bg: isDarkMode \? 'bg-slate-900/40 hover:bg-slate-800/60' : 'bg-white border-black',
                            border: 'border-black hover:border-black/70',
                          \},
                          \{
                            bg: isDarkMode \? 'bg-slate-900/40 hover:bg-slate-800/60' : 'bg-white border-black',
                            border: 'border-black hover:border-black/70',
                          \},
                          \{
                            bg: isDarkMode \? 'bg-slate-900/40 hover:bg-slate-800/60' : 'bg-white border-black',
                            border: 'border-black hover:border-black/70',
                          \},
                          \{
                            bg: isDarkMode \? 'bg-slate-900/40 hover:bg-slate-800/60' : 'bg-white border-black',
                            border: 'border-black hover:border-black/70',
                          \}
                        \];"""

new_main_themes = r"""                        const libThemes = [
                          {
                            bg: isDarkMode ? 'bg-indigo-950/30 shadow-indigo-900/20 hover:bg-indigo-900/40' : 'bg-indigo-50 shadow-indigo-200/50 hover:bg-indigo-100/80',
                            border: isDarkMode ? 'border-indigo-800/50 hover:border-indigo-700' : 'border-indigo-200 hover:border-indigo-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-emerald-950/30 shadow-emerald-900/20 hover:bg-emerald-900/40' : 'bg-emerald-50 shadow-emerald-200/50 hover:bg-emerald-100/80',
                            border: isDarkMode ? 'border-emerald-800/50 hover:border-emerald-700' : 'border-emerald-200 hover:border-emerald-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-rose-950/30 shadow-rose-900/20 hover:bg-rose-900/40' : 'bg-rose-50 shadow-rose-200/50 hover:bg-rose-100/80',
                            border: isDarkMode ? 'border-rose-800/50 hover:border-rose-700' : 'border-rose-200 hover:border-rose-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-amber-950/30 shadow-amber-900/20 hover:bg-amber-900/40' : 'bg-amber-50 shadow-amber-200/50 hover:bg-amber-100/80',
                            border: isDarkMode ? 'border-amber-800/50 hover:border-amber-700' : 'border-amber-200 hover:border-amber-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-violet-950/30 shadow-violet-900/20 hover:bg-violet-900/40' : 'bg-violet-50 shadow-violet-200/50 hover:bg-violet-100/80',
                            border: isDarkMode ? 'border-violet-800/50 hover:border-violet-700' : 'border-violet-200 hover:border-violet-300',
                          }
                        ];"""
content = re.sub(old_main_themes, new_main_themes, content)


# 2. Fix the bottom nav wrapper
old_nav = r"<nav className={`lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 backdrop-blur-xl border px-3 py-2\.5 sm:py-3 rounded-3xl shadow-2xl shadow-blue-500/15 flex items-center gap-1\.5 sm:gap-2 z-\[90\] \$\{isDarkMode \? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'\}`}>"
new_nav = r"<nav className={`lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 w-[96vw] max-w-sm sm:max-w-md backdrop-blur-xl border px-1.5 sm:px-3 py-2 sm:py-2.5 rounded-[2rem] shadow-2xl shadow-blue-500/15 flex items-center justify-between sm:justify-center gap-0.5 sm:gap-1.5 z-[90] ${isDarkMode ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'}`}>"
content = content.replace(old_nav, new_nav)

# 3. Fix the TabButton to be smaller and flexible
old_tab_button = r"const TabButton = \(\{ active, onClick, icon, label, isDarkMode \}: any\) => \(\n  <button onClick=\{onClick\} className={`flex items-center gap-2 px-4 py-2\.5 rounded-2xl font-black text-\[10px\] uppercase tracking-widest transition-all whitespace-nowrap active:scale-95 \$\{active \? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/20' : isDarkMode \? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'\}`}>\n    \{React\.cloneElement\(icon, \{ size: 18, fill: active \? \"currentColor\" : \"none\" \}\)\}\n    <span className={`\$\{active \? 'inline' : 'hidden md:inline'\}`}>\{label\}<\/span>\n  <\/button>\n\);"
new_tab_button = r"""const TabButton = ({ active, onClick, icon, label, isDarkMode }: any) => (
  <button onClick={onClick} className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 rounded-2xl font-black text-[9px] sm:text-[10px] uppercase tracking-widest transition-all whitespace-nowrap active:scale-95 ${active ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30 ring-2 ring-blue-400/20' : isDarkMode ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/50'}`}>
    {React.cloneElement(icon, { size: 16, fill: active ? "currentColor" : "none" })}
    <span className={`${active ? 'inline' : 'hidden md:inline'}`}>{label}</span>
  </button>
);"""
content = re.sub(old_tab_button, new_tab_button, content)


with open("App.tsx", "w") as f:
    f.write(content)
