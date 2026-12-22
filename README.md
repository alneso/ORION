# Portal Escolar · fase 1

Protótipo responsivo em português para localizar alunos e abrir a ficha consolidada, com filtros por ano/turma/situação, indicadores, inclusão de FO positivo, dispensa e ocorrência, controle por perfil e append protegido por bloqueio. O Google Sheets permanece como fonte única. O protótipo **não está conectado** à pasta compartilhada: nenhum dado real foi copiado para esta interface.

## Como visualizar

Abra `index.html` para ver a interface. Como a integração não está configurada, a busca e os lançamentos permanecem desativados. A página não inclui dados fictícios de alunos nem credenciais de demonstração.

## O que a planilha contém

O anexo `base_dados_1.xlsx` foi lido sem gravações. Foram identificadas 16 abas. O mapa completo das abas, cabeçalhos detectados, número da linha de cabeçalho e tipos observados está em `workbook-map.json`. O mapeamento encontrou cabeçalhos em linhas diferentes e colunas auxiliares/mescladas; por isso, o backend procura os campos pelo nome e interrompe a gravação quando não reconhece os cabeçalhos exigidos.

| Aba | Linha de cabeçalho identificada | Uso / chave observada |
|---|---:|---|
| `Bancodados` | 2 | Cadastro principal; `NR` é a chave. Inclui contatos e identificadores pessoais, que não são enviados à interface. |
| `FO POSITIVO` | 1 | Data do fato, NR, nome, turma, observador e descrição. |
| `DISPENSAS` | 2 | Aluno, turma, data, tipo, status, quantidade de dias e período. |
| `1º ANO`, `2º ANO`, `3º ANO` | 2 | Ocorrências, classificação, julgamento e medidas. A estrutura não tem uma coluna NR claramente identificada no cabeçalho detectado. |
| `DIAS PERDIDOS 1º ANO`, `DIAS PERDIDOS 2º ANO`, `DIAS PERDIDOS 3º ANO` | 2 | Resumos por aluno e totais/colunas por data. |
| `Carômetro1ano` | 1 | Carômetro do 1º ano; não foi possível confirmar, pelo cabeçalho, a associação segura entre cada imagem e o NR. |
| `QUADROS`, `Listar Dados`, `DADOSFO`, `OBSERVAÇÕES`, `COMPORTAMENTO`, `ATUALIZAÇAO EMAIL` | variável | Quadros, dados auxiliares e históricos; ver o mapa para os cabeçalhos detectados. |

As contagens de linhas refletem as linhas presentes no XLSX; não significam necessariamente que todas sejam registros ativos. Datas Excel podem estar armazenadas como números seriais. O arquivo de mapa não contém valores das células de alunos.

## Instalação segura no Google Apps Script

1. Confirme com a escola qual planilha da pasta compartilhada é a fonte oficial e que a conta de implantação tem acesso de edição. A pasta não estava acessível pelas integrações desta sessão; o arquivo `.xlsx` anexado não foi tratado como substituto da fonte Google.
2. Crie um projeto Apps Script **dentro da organização**. Copie `Code.gs`, `appsscript.json`, `IndexTemplate.html`, `app.js` e `styles.css` para o projeto. Em Apps Script, crie os arquivos HTML com os nomes `IndexTemplate`, `app` e `styles`; `app.js` deve ser colado em `app.html` e `styles.css` em `styles.html`. O arquivo HTML `IndexTemplate.html` é a interface servida.
3. Em **Configurações do projeto → Propriedades do script**, cadastre:
   - `SHEET_ID`: ID da planilha oficial, obtido de sua URL após confirmação.
   - `USER_ROLES_JSON`: objeto JSON com e-mails institucionais individuais e seus perfis aprovados. Exemplo de formato: `{"pessoa@escola.gov.br":"monitor"}`.
   - `WRITE_ROLES_JSON`: lista JSON dos perfis autorizados a lançar registros. Deixe `[]` até a escola aprovar a matriz de permissões.
4. Publique como **Aplicativo da Web**, executado como o usuário que acessa, restrito às contas da organização. Cada usuário precisa de acesso à planilha. Não publique como acesso anônimo ou “qualquer pessoa”.
5. Faça uma verificação com a equipe responsável usando uma cópia de homologação da planilha antes de habilitar gravação na fonte oficial. O backend usa `LockService` e `appendRow` sob bloqueio para serializar lançamentos do aplicativo; ele não cria abas nem reescreve registros existentes.

O backend emite eventos de abertura, consulta e inclusão no log de execução do Apps Script (Cloud Logging). Configure retenção e acesso aos logs com o administrador da organização antes de considerar isso um trilho de auditoria institucional. O app não altera cadastros nem julga ocorrências.

## Confirmações necessárias antes de usar dados reais

- **Origem:** identificar a planilha Google oficial e confirmar se seu esquema atual é o mesmo do anexo.
- **Perfis:** aprovar o que monitor, sargenteante, comandante e administrador podem consultar, incluir, julgar ou corrigir. A lista padrão de escrita está vazia e não há conta inicial `admin/admin`.
- **Dados sensíveis:** definir quem precisa visualizar CPF e contatos familiares. Nesta versão, esses campos são omitidos do payload de consulta para todos os perfis.
- **Ocorrências:** confirmar como as abas anuais relacionam aluno e NR. A escrita será bloqueada quando os cabeçalhos mínimos não forem reconhecidos; não se deve adivinhar a coluna de ligação.
- **Fotos:** a associação da imagem do carômetro ao aluno ainda não foi confirmada. A ficha apresenta “Foto não disponível” até haver um mapeamento validado.
- **Atualização e correção:** a fase 1 inclui append controlado. Edição/retificação de registros existentes requer definição dos campos imutáveis, chave do registro e regra de revisão; nenhum update é feito nesta versão.
- **Implantação e auditoria:** confirmar domínio, publicação, política de retenção dos logs e responsáveis por remover acessos.

## Limites conhecidos

Não foi possível consultar a pasta do Drive nem verificar a planilha Google em tempo real; não foi instalado conector Google nesta sessão. Assim, a conexão real, a implantação e o fluxo de autorização não foram exercitados. O formato de células do anexo tem linhas de cabeçalho desiguais e colunas auxiliares; ocorrências anuais e carômetro precisam de validação com a escola antes de liberar gravação/consulta integral.
