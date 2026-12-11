import re

with open("App.tsx", "r") as f:
    content = f.read()

# 1. Remove padding from the outer immersive-folder-workspace
old_outer = r"className={`fixed inset-0 z-\[300\] w-screen h-screen flex flex-col p-4 sm:p-6 lg:p-8 overflow-y-auto no-scrollbar \$\{"
new_outer = r"className={`fixed inset-0 z-[300] w-screen h-screen flex flex-col overflow-y-auto no-scrollbar ${"
content = re.sub(old_outer, new_outer, content)

# 2. Add padding to the inner w-full max-w-7xl wrapper EXCEPT top padding for mobile (to let header stick flush)
old_inner = r"<div className=\"w-full max-w-7xl 2xl:max-w-\[1600px\] mx-auto flex flex-col flex-1 min-h-0\">"
new_inner = r'<div className="w-full max-w-7xl 2xl:max-w-[1600px] mx-auto flex flex-col flex-1 min-h-0 px-4 sm:px-6 lg:px-8 pb-8">'
content = content.replace(old_inner, new_inner)

# 3. Update Mobile Header to remove negative margins, be fully solid, and slightly smaller
old_mobile_header = r"<div className={`sticky top-0 z-30 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 px-4 sm:px-6 pt-3\.5 pb-2\.5 border-b shadow-xs backdrop-blur-md transition-colors \$\{\n                                  isDarkMode \n                                    \? 'bg-slate-950/95 border-slate-800/80 shadow-slate-950/50' \n                                    : 'bg-slate-50/95 border-slate-200/80 shadow-slate-200/50'\n                                \}`}>\n                                  \{\/\* Single Line Top Navigation & Actions Bar \*\/}\n                                  <div className=\"flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0\.5 mb-2 flex-nowrap\">"

new_mobile_header = r"""<div className={`sticky top-0 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-2 pb-2 border-b shadow-sm transition-colors ${
                                  isDarkMode 
                                    ? 'bg-slate-950 border-slate-800/80 shadow-slate-950/50' 
                                    : 'bg-slate-50 border-slate-200/80 shadow-slate-200/50'
                                }`}>
                                  {/* Single Line Top Navigation & Actions Bar */}
                                  <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0.5 mb-1.5 flex-nowrap">"""
content = re.sub(old_mobile_header, new_mobile_header, content)

# 4. Update Desktop Header similarly (if it has negative margins)
old_desktop_header = r"<div className={`sticky top-0 z-30 -mx-4 sm:-mx-6 lg:-mx-8 -mt-4 sm:-mt-6 lg:-mt-8 px-4 sm:px-6 lg:px-8 pt-6 pb-4 border-b shadow-xs backdrop-blur-md transition-colors \$\{\n                                  isDarkMode\n                                    \? 'bg-slate-950/95 border-slate-800/80 shadow-slate-950/50'\n                                    : 'bg-slate-50/95 border-slate-200/80 shadow-slate-200/50'\n                                \}`}>"
new_desktop_header = r"""<div className={`sticky top-0 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pt-4 pb-3 border-b shadow-sm transition-colors ${
                                  isDarkMode
                                    ? 'bg-slate-950 border-slate-800/80 shadow-slate-950/50'
                                    : 'bg-slate-50 border-slate-200/80 shadow-slate-200/50'
                                }`}>"""
content = re.sub(old_desktop_header, new_desktop_header, content)


with open("App.tsx", "w") as f:
    f.write(content)
