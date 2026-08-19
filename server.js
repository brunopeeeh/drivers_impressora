const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Usar CORS para permitir requisições do frontend
app.use(cors());
app.use(express.json());

const crypto = require('crypto');
const DB_FILE = path.join(__dirname, 'impressoras.json');
const DRIVERS_FILE = path.join(__dirname, 'drivers.json');

// Helper to load DB and do initial migration
function loadDB() {
    if (!fs.existsSync(DB_FILE)) {
        if (fs.existsSync(DRIVERS_FILE)) {
            const driversData = JSON.parse(fs.readFileSync(DRIVERS_FILE, 'utf8'));
            const impressoras = [];
            let ordem = 0;
            
            for (const [brand, models] of Object.entries(driversData.printers)) {
                for (const model of models) {
                    impressoras.push({
                        id: crypto.randomUUID(),
                        nome: `${brand} - ${model.modelo}`,
                        ativo: true,
                        conexao_rede: false,
                        windows_recomendado: 'Windows 10/11',
                        video_url: '',
                        imagem_url: '',
                        download_url: model.download.driver_x64 || model.download.driver_x86 || model.download.driver || '',
                        downloads: {
                            driver_x86: model.download.driver_x86 || null,
                            driver_x64: model.download.driver_x64 || null,
                            driver: model.download.driver || null,
                            utility: model.download.utility || null,
                            manual: model.download.manual || null
                        },
                        ordem: ordem++
                    });
                }
            }
            fs.writeFileSync(DB_FILE, JSON.stringify(impressoras, null, 2));
            return impressoras;
        }
        return [];
    }
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// API Printers CRUD
app.get('/api/printers', (req, res) => {
    try {
        const db = loadDB();
        res.json(db.sort((a, b) => a.ordem - b.ordem));
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/printers', (req, res) => {
    try {
        const db = loadDB();
        const maxOrdem = db.length > 0 ? Math.max(...db.map(p => p.ordem)) : -1;
        const newPrinter = {
            id: crypto.randomUUID(),
            ...req.body,
            ordem: maxOrdem + 1
        };
        db.push(newPrinter);
        saveDB(db);
        res.status(201).json(newPrinter);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.put('/api/printers/reorder', (req, res) => {
    try {
        const { printers } = req.body;
        if (!Array.isArray(printers)) return res.status(400).json({ error: 'Invalid data format array expected' });
        
        let db = loadDB();
        for (const update of printers) {
            const index = db.findIndex(p => p.id === update.id);
            if (index !== -1) {
                db[index].ordem = update.ordem;
            }
        }
        saveDB(db);
        res.json({ success: true, message: "Reordered" });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

app.put('/api/printers/:id', (req, res) => {
    try {
        const db = loadDB();
        const index = db.findIndex(p => p.id === req.params.id);
        if (index === -1) return res.status(404).json({ error: 'Printer not found' });
        
        db[index] = { ...db[index], ...req.body, id: req.params.id };
        saveDB(db);
        res.json(db[index]);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.delete('/api/printers/:id', (req, res) => {
    try {
        let db = loadDB();
        db = db.filter(p => p.id !== req.params.id);
        saveDB(db);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Servir arquivos estáticos
app.use(express.static(__dirname));

// Rota para obter lista de pastas da pasta 'printers'
app.get('/api/folders', (req, res) => {
    try {
        const dirPath = path.join(__dirname, 'printers');
        const items = fs.readdirSync(dirPath, { withFileTypes: true });
        
        // Filtrar apenas diretórios
        const folders = items
            .filter(item => item.isDirectory())
            .map(item => item.name)
            .sort();
        
        res.json(folders);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Rota para obter lista de arquivos - suporta caminhos aninhados
app.get('/api/files/*', (req, res) => {
    try {
        const folderPath = path.join(__dirname, 'printers', req.params[0]);
        
        // Verificar se o diretório existe
        if (!fs.existsSync(folderPath)) {
            return res.status(404).json({ error: 'Pasta não encontrada' });
        }
        
        // Verificar se é um diretório
        const stats = fs.statSync(folderPath);
        if (!stats.isDirectory()) {
            return res.status(400).json({ error: 'Caminho não é um diretório' });
        }
        
        // Ler arquivos e subdiretórios
        const items = fs.readdirSync(folderPath, { withFileTypes: true });
        
        const files = items.map(item => ({
            name: item.name,
            isDirectory: item.isDirectory()
        }));
        
        res.json(files);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

const server = app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});

server.on('error', (err) => {
    console.error('Erro ao iniciar servidor:', err.message);
    process.exit(1);
});
