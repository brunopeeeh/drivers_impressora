// Árvore em cascata (lazy-load) para pasta 'printers'
document.addEventListener('DOMContentLoaded', init);

function init() {
    buildTree();
}

async function fetchJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return res.json();
}

function encodePath(path) {
    return path.split('/').map(encodeURIComponent).join('/');
}

// Icons (SVGs)
const icons = {
    caretRight: `<svg class="w-4 h-4 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path></svg>`,
    folder: `<svg class="w-5 h-5 text-brand-text opacity-80" fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"></path></svg>`,
    file: `<svg class="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>`,
    download: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>`,
    empty: `<svg class="w-5 h-5 opacity-40 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"></path></svg>`
};

async function buildTree() {
    const root = document.getElementById('impressoras-list');
    const loader = document.getElementById('loading-folders');

    if (loader) loader.classList.remove('hidden');
    root.innerHTML = '';

    try {
        const folders = await fetchJSON('/api/folders');
        folders.forEach(name => {
            root.appendChild(createFolderNode(name));
        });
    } catch (err) {
        root.innerHTML = `<li class="text-red-600 p-3 bg-red-50 font-medium rounded border border-red-200">Erro ao carregar pastas: ${err.message}</li>`;
    } finally {
        if (loader) loader.classList.add('hidden');
    }
}

function createFolderNode(name, parentPath = '') {
    const fullPath = parentPath ? `${parentPath}/${name}` : name;

    const li = document.createElement('li');
    li.className = 'select-none';

    // Container do item
    const itemDiv = document.createElement('div');
    itemDiv.className = 'flex items-center gap-2 p-2 hover:bg-brand-hover rounded-sm cursor-pointer transition-colors border border-transparent group';

    const caretSpan = document.createElement('span');
    caretSpan.className = 'shrink-0 text-brand-text opacity-60 group-hover:opacity-100 flex items-center justify-center w-5 h-5';
    caretSpan.innerHTML = icons.caretRight;

    const folderIconSpan = document.createElement('span');
    folderIconSpan.className = 'shrink-0 flex items-center justify-center';
    folderIconSpan.innerHTML = icons.folder;

    const label = document.createElement('span');
    label.className = 'font-medium text-sm text-brand-text truncate';
    label.textContent = name;

    itemDiv.appendChild(caretSpan);
    itemDiv.appendChild(folderIconSpan);
    itemDiv.appendChild(label);

    const childrenContainer = document.createElement('ul');
    childrenContainer.className = 'hidden flex-col gap-1 pl-6 mt-1 border-l-2 border-brand-hover ml-[11px]';
    childrenContainer.dataset.loaded = 'false';

    let expanded = false;

    async function toggleExpand(e) {
        e.stopPropagation();

        const svgCaret = caretSpan.querySelector('svg');

        if (!expanded) {
            svgCaret.classList.add('rotate-90');
            childrenContainer.classList.remove('hidden');
            childrenContainer.classList.add('flex');

            if (childrenContainer.dataset.loaded === 'false') {
                try {
                    caretSpan.innerHTML = `<svg class="animate-spin h-4 w-4 text-brand-text" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;

                    const files = await fetchJSON(`/api/files/${encodePath(fullPath)}`);

                    caretSpan.innerHTML = icons.caretRight;
                    const restoredSvgCaret = caretSpan.querySelector('svg');
                    restoredSvgCaret.classList.add('rotate-90'); // keep rotated state

                    if (files.length === 0) {
                        const empty = document.createElement('li');
                        empty.className = 'flex items-center gap-2 p-2 text-sm text-gray-400 italic';
                        empty.innerHTML = `${icons.empty} (vazio)`;
                        childrenContainer.appendChild(empty);
                    } else {
                        files.forEach(f => {
                            if (f.isDirectory) {
                                childrenContainer.appendChild(createFolderNode(f.name, fullPath));
                            } else {
                                const fileLi = document.createElement('li');
                                fileLi.className = 'flex items-center gap-2 p-2 hover:bg-gray-50 rounded-sm cursor-pointer transition-colors border border-transparent group';

                                const fileIconSpan = document.createElement('span');
                                fileIconSpan.innerHTML = icons.file;

                                const fileName = document.createElement('span');
                                fileName.className = 'text-sm text-gray-700 truncate group-hover:text-brand-text group-hover:font-medium transition-colors';
                                fileName.textContent = f.name;

                                fileLi.appendChild(fileIconSpan);
                                fileLi.appendChild(fileName);

                                fileLi.addEventListener('click', function (ev) {
                                    ev.stopPropagation();
                                    showFileDetails(fullPath + '/' + f.name, f.name, fullPath);
                                });
                                childrenContainer.appendChild(fileLi);
                            }
                        });
                    }
                    childrenContainer.dataset.loaded = 'true';
                } catch (err) {
                    caretSpan.innerHTML = icons.caretRight;
                    const errLi = document.createElement('li');
                    errLi.className = 'text-red-500 text-sm p-2 bg-red-50 rounded';
                    errLi.textContent = 'Erro ao carregar';
                    childrenContainer.appendChild(errLi);
                    childrenContainer.dataset.loaded = 'true';
                }
            }
        } else {
            svgCaret.classList.remove('rotate-90');
            childrenContainer.classList.add('hidden');
            childrenContainer.classList.remove('flex');
        }
        expanded = !expanded;
    }

    caretSpan.addEventListener('click', toggleExpand);
    itemDiv.addEventListener('click', function (e) {
        e.stopPropagation();

        // Remove selection from others
        document.querySelectorAll('#impressoras-list .bg-brand-hover.border-brand-text').forEach(el => {
            el.classList.remove('bg-brand-hover', 'border-brand-text', 'shadow-[2px_2px_0_0_#0D547F]');
            el.classList.add('border-transparent');
        });

        // highlight selection
        itemDiv.classList.remove('border-transparent');
        itemDiv.classList.add('bg-brand-hover', 'border-brand-text', 'shadow-[2px_2px_0_0_#0D547F]');

        showFolderContents(fullPath, name);
    });

    li.appendChild(itemDiv);
    li.appendChild(childrenContainer);
    return li;
}

async function showFolderContents(folderPath, folderName) {
    const results = document.getElementById('results');
    const title = document.getElementById('results-title');
    const subtitle = document.getElementById('results-subtitle');

    title.textContent = folderName;
    subtitle.textContent = folderPath;

    // Obter o nome da marca/fabricante pela string do folderPath
    // folderPath exemplo: "Bematech" ou "Bematech/Drivers"
    // Extraímos o primeiro segmento antes da primeira barra
    const brandName = folderPath.split('/')[0].toLowerCase().trim();
    const brandLogoUrl = `/assets/logos/${brandName}.png`; // Pressume-se que o usuário coloque bematech.png, argox.png, etc na pasta assets/logos/

    results.innerHTML = `<div class="flex items-center justify-center p-8"><svg class="animate-spin h-8 w-8 text-brand-text opacity-50" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg></div>`;

    try {
        const files = await fetchJSON(`/api/files/${encodePath(folderPath)}`);

        results.innerHTML = '';

        if (files.length === 0) {
            results.innerHTML = `
                <div class="flex flex-col items-center justify-center h-full text-center opacity-50 space-y-4">
                    ${icons.empty}
                    <p class="text-lg font-medium">Pasta Vazia</p>
                    <p class="text-sm">Nenhum driver ou manual encontrado nesta pasta.</p>
                </div>
            `;
            return;
        }

        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4';

        files.forEach(f => {
            const card = document.createElement('div');
            card.className = 'bg-white border-2 border-brand-text/20 hover:border-brand-text hover:shadow-[4px_4px_0_0_#0D547F] p-4 rounded-sm transition-all cursor-pointer flex flex-col justify-between group relative overflow-hidden';

            const isDir = f.isDirectory;

            // Lógica de ícone atualizada: se for diretório é pasta, se for arquivo usa a logo da marca ou faz fallback para icons.file
            let iconHtml;
            if (isDir) {
                iconHtml = `<div class="text-brand-text w-10 h-10 mb-3 relative z-10">${icons.folder}</div>`;
            } else {
                iconHtml = `
                     <div class="relative z-10 w-10 h-10 mb-3 flex items-center justify-start overflow-hidden">
                         <img src="${brandLogoUrl}" alt="${brandName}" class="w-full h-full object-contain object-left group-hover:scale-105 transition-transform" onerror="this.outerHTML='<div class=\\'text-gray-400 group-hover:text-brand-text transition-colors w-10 h-10\\'>${icons.file.replace(/"/g, '&quot;')}</div>'" />
                     </div>
                 `;
            }

            card.innerHTML = `
                <div class="relative z-10">
                    ${iconHtml}
                    <h3 class="font-bold text-sm text-brand-text break-words line-clamp-2" title="${f.name}">${f.name}</h3>
                </div>
                <div class="mt-4 flex items-center justify-between text-xs font-semibold text-brand-text/60 group-hover:text-brand-text transition-colors relative z-10">
                    ${isDir ? 'PASTA' : 'ARQUIVO'}
                    ${!isDir ? `<a href="/printers/${encodePath(folderPath)}/${encodeURIComponent(f.name)}" download target="_blank" class="p-1.5 bg-brand-bg rounded-sm border border-brand-text/20 hover:bg-brand-text hover:text-white transition-colors" onclick="event.stopPropagation()">${icons.download}</a>` : ''}
                </div>
            `;

            // Se for diretório, não baixa, abre
            if (isDir) {
                card.addEventListener('click', () => {
                    showFolderContents(`${folderPath}/${f.name}`, f.name);
                });
            } else {
                card.addEventListener('click', () => {
                    showFileDetails(`${folderPath}/${f.name}`, f.name, folderPath);
                });
            }

            grid.appendChild(card);
        });

        results.appendChild(grid);
    } catch (err) {
        results.innerHTML = `
            <div class="bg-red-50 border-2 border-red-500 text-red-700 p-6 rounded-sm shadow-[4px_4px_0_0_#ef4444] max-w-lg mx-auto mt-10">
                <h3 class="font-bold text-lg mb-2 flex items-center gap-2">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    Erro ao carregar a pasta
                </h3>
                <p class="font-mono text-sm bg-white p-2 border border-red-200">${err.message}</p>
            </div>
        `;
    }
}

function showFileDetails(filePath, fileName, parentPath = '') {
    const results = document.getElementById('results');
    const title = document.getElementById('results-title');
    const subtitle = document.getElementById('results-subtitle');

    title.textContent = fileName;
    subtitle.textContent = filePath;

    const fileExt = fileName.split('.').pop().toLowerCase();

    let previewContent = '';

    if (['png', 'jpg', 'jpeg', 'gif', 'svg'].includes(fileExt)) {
        previewContent = `<img src="/printers/${encodePath(filePath)}" alt="${fileName}" class="max-w-full max-h-[60vh] object-contain border-2 border-brand-text/10 rounded" />`;
    } else if (fileExt === 'pdf') {
        previewContent = `<iframe src="/printers/${encodePath(filePath)}" class="w-full h-[60vh] border-2 border-brand-text rounded-sm"></iframe>`;
    } else if (['txt', 'json', 'log', 'ini'].includes(fileExt)) {
        previewContent = `
            <div class="bg-gray-50 border-2 border-brand-text/20 p-4 overflow-auto max-h-[60vh] rounded-sm relative">
                <div class="absolute top-2 right-2 flex gap-2">
                    <span class="px-2 py-1 bg-white border border-brand-text/20 text-xs font-mono rounded text-brand-text/60">${fileExt.toUpperCase()}</span>
                </div>
                <iframe src="/printers/${encodePath(filePath)}" class="w-full min-h-[50vh]"></iframe>
            </div>`;
    } else {
        previewContent = `
            <div class="bg-brand-hover border-2 border-brand-text/30 p-12 text-center rounded-sm border-dashed">
                <div class="flex justify-center mb-4 text-brand-text opacity-50">
                   ${icons.file}
                </div>
                <h3 class="text-xl font-bold text-brand-text mb-2">Visualização não suportada</h3>
                <p class="text-brand-text/70 mb-6 font-medium">Arquivos do formato .${fileExt} não podem ser renderizados diretamente no navegador.</p>
                <a href="/printers/${encodePath(filePath)}" download target="_blank" class="inline-flex items-center gap-2 bg-brand-text text-white px-6 py-3 font-bold rounded-sm hover:bg-white hover:text-brand-text border-2 border-brand-text transition-colors shadow-[4px_4px_0_0_#83CEF6] hover:shadow-[4px_4px_0_0_#0D547F]">
                    ${icons.download}
                    Fazer Download
                </a>
            </div>
        `;
    }

    const backButtonText = parentPath ? parentPath.split('/').pop() : 'Voltar';

    results.innerHTML = `
        <div class="max-w-4xl mx-auto space-y-6">
            <div class="flex items-center justify-between flex-wrap gap-4">
                <button onclick="showFolderContents('${parentPath}', '${backButtonText}')" class="inline-flex items-center gap-2 text-sm font-semibold text-brand-text hover:underline transition-colors shrink-0">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                    Retornar para a pasta
                </button>
                
                <a href="/printers/${encodePath(filePath)}" download target="_blank" class="inline-flex items-center gap-2 bg-brand-text text-white px-4 py-2 font-bold text-sm rounded-sm hover:bg-white hover:text-brand-text border-2 border-brand-text transition-colors shadow-[2px_2px_0_0_#83CEF6] hover:shadow-[2px_2px_0_0_#0D547F] shrink-0">
                    ${icons.download}
                    Download do Arquivo
                </a>
            </div>
            
            <div class="bg-white">
                ${previewContent}
            </div>
        </div>
    `;
}
