const express = require("express");
const jwt = require("jsonwebtoken");
const PDFDocument = require("pdfkit");
const fs = require("fs");

const app = express();
const PORT = 3000;
const SECRET_KEY = "chave_secreta_aqui";

// --- Middlewares GLOBAIS ---
// O express.json() deve ser aplicado GLOBALMENTE antes de qualquer rota que use req.body
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Dados Mockados ---

// Usuário mockado para login
const MOCKED_USER = {
  email: "suporte@netcom.com",
  senha: "123",
  nome: "Suporte Netcom",
};

// Array de chamados mockados
let chamados = [
  {
    id: 1,
    titulo: "Sem conexão na Rua A",
    descricao: "Cliente sem acesso à internet desde as 10h.",
    status: "Aberto",
    cliente: "João Silva",
  },
  {
    id: 2,
    titulo: "Lentidão na rede",
    descricao: "Velocidade de download muito baixa.",
    status: "Em Atendimento",
    cliente: "Maria Oliveira",
  },
  {
    id: 3,
    titulo: "Troca de Roteador",
    descricao: "Roteador antigo precisa ser substituído.",
    status: "Fechado",
    cliente: "Pedro Souza",
  },
];

let nextId = chamados.length + 1;

// --- Middlewares ESPECÍFICOS ---

/**
 * Middleware de restrição de acesso por dia da semana.
 * Permite acesso apenas de segunda a sexta-feira (dias 1 a 5).
 */
const acessoDiasUteis = (req, res, next) => {
  const data = new Date();
  const diaSemana = data.getDay(); // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado

  if (diaSemana >= 1 && diaSemana <= 5) {
    next(); // Permite o acesso
  } else {
    res
      .status(403)
      .json({ erro: "Acesso permitido apenas de segunda a sexta-feira." });
  }
};

/**
 * Middleware de autenticação JWT.
 * Verifica se o token JWT está presente e é válido.
 */
const verificarToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // Espera "Bearer TOKEN"

  if (token == null) return res.sendStatus(401); // Não autorizado

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) return res.sendStatus(403); // Token inválido/expirado
    req.user = user; // Adiciona os dados do usuário ao request
    next();
  });
};

// --- Rotas ---

// POST /logar – Autenticação e geração de token JWT
// ESTA ROTA NÃO USA os middlewares de dias úteis e token
app.post("/logar", (req, res) => {
  const { email, senha } = req.body;

  if (email === MOCKED_USER.email && senha === MOCKED_USER.senha) {
    // Gera o token JWT simulado
    const token = jwt.sign(
      { email: MOCKED_USER.email, nome: MOCKED_USER.nome },
      SECRET_KEY,
      { expiresIn: "1h" }
    );
    return res.json({ token });
  }

  res.status(401).json({ erro: "Credenciais inválidas" });
});

// Aplica o middleware de restrição de dias úteis APENAS às rotas protegidas
app.use("/chamados", acessoDiasUteis);
app.use("/relatorio", acessoDiasUteis);

// Aplica o middleware de verificação de token APENAS às rotas protegidas
app.use("/chamados", verificarToken);
app.use("/relatorio", verificarToken);

// GET /chamados – Retorna a lista de chamados
app.get("/chamados", (req, res) => {
  res.json(chamados);
});

// POST /chamados – Insere um novo chamado
app.post("/chamados", (req, res) => {
  const { titulo, descricao, cliente } = req.body;

  if (!titulo || !descricao || !cliente) {
    return res
      .status(400)
      .json({ erro: "Título, descrição e cliente são obrigatórios." });
  }

  const novoChamado = {
    id: nextId++,
    titulo,
    descricao,
    status: "Aberto",
    cliente,
    dataAbertura: new Date().toISOString(),
  };

  chamados.push(novoChamado);
  res.status(201).json(novoChamado);
});

// DELETE /chamados/:id – Exclui um chamado pelo ID
app.delete("/chamados/:id", (req, res) => {
  const id = parseInt(req.params.id);
  const index = chamados.findIndex((c) => c.id === id);

  if (index === -1) {
    return res.status(404).json({ erro: "Chamado não encontrado." });
  }

  const chamadoExcluido = chamados.splice(index, 1);
  res.json({
    mensagem: `Chamado ${id} excluído com sucesso.`,
    chamado: chamadoExcluido[0],
  });
});

// GET /chamados/:id – Busca um chamado específico pelo código (ID)
app.get("/chamados/:id", (req, res) => {
  const id = parseInt(req.params.id);
  const chamado = chamados.find((c) => c.id === id);

  if (!chamado) {
    return res.status(404).json({ erro: "Chamado não encontrado." });
  }

  res.json(chamado);
});

// GET /relatorio – Gera e disponibiliza para download um arquivo PDF
app.get("/relatorio", (req, res) => {
  const doc = new PDFDocument();
  const filename = "relatorio_chamados.pdf";

  // Configura o cabeçalho para download
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

  // Pipe o PDF para a resposta HTTP
  doc.pipe(res);

  // Conteúdo do PDF
  doc
    .fontSize(25)
    .text("Relatório de Chamados - Netcom Telecom", { align: "center" });
  doc.moveDown();

  chamados.forEach((chamado) => {
    doc.fontSize(16).text(`ID: ${chamado.id} - Título: ${chamado.titulo}`, {
      underline: true,
    });
    doc.fontSize(12).text(`Cliente: ${chamado.cliente}`);
    doc.text(`Status: ${chamado.status}`);
    doc.text(`Descrição: ${chamado.descricao}`);
    doc.moveDown();
  });

  // Finaliza o PDF
  doc.end();
});

// --- Inicialização do Servidor ---

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  console.log("Rotas disponíveis:");
  console.log("POST /logar (Acesso livre)");
  console.log("--- Rotas com restrição de dia útil e JWT ---");
  console.log("GET /chamados");
  console.log("POST /chamados");
  console.log("DELETE /chamados/:id");
  console.log("GET /chamados/:id");
  console.log("GET /relatorio (Gera PDF)");
});
