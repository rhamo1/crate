# Crate

Gerenciador de samples locais: indexa suas pastas, classifica cada sample (categoria, one-shot ou loop, BPM, tom), deixa buscar, filtrar, ouvir e arrastar direto para a DAW.

O Crate só lê os seus arquivos. Nada é movido, renomeado ou apagado; a única coisa que ele grava é o WAV novo quando você exporta uma mistura de camadas.

## Como abrir

### Windows

![Passo a passo para instalar no Windows](docs/instalar-windows.gif)

- **Jeito fácil (recomendado):** na página [Releases](../../releases/latest), baixe o `Crate-Setup-….exe` e dê dois cliques. Ele instala o Crate e, daí em diante, **se atualiza sozinho** quando sai versão nova.
- **Sem instalar:** baixe o `Crate-…-portable.exe`. Funciona igual, mas não se atualiza sozinho: ele só avisa quando há versão nova. Na primeira vez o Windows pode mostrar um aviso azul: clique em "Mais informações" e depois em "Executar assim mesmo".
- **Pelo código:** instale o [Node.js LTS](https://nodejs.org), baixe esta pasta e dê dois cliques em `Abrir Crate.bat`.

### Mac

![Passo a passo para instalar no Mac](docs/instalar-mac.gif)

- **Jeito fácil:** na página [Releases](../../releases/latest), baixe o `Crate-…-mac.dmg`, abra e arraste o Crate para a pasta Aplicativos. O mesmo arquivo serve para Mac com chip Apple e para Mac Intel. Na primeira vez o Mac mostra um aviso dizendo que não pôde verificar o app: clique em "OK", vá em Ajustes do Sistema → Privacidade e Segurança e clique em "Abrir Mesmo Assim".
- **Pelo código (terminal):** instale o [Node.js LTS](https://nodejs.org), baixe esta pasta (botão verde "Code" → "Download ZIP" no GitHub), descompacte e dê dois cliques em `Abrir Crate.command`, ou rode `./run.sh` no terminal dentro da pasta. A primeira vez demora alguns minutos porque baixa as dependências.

Nos dois jeitos o Mac precisa ter o macOS 12 (Monterey) ou mais novo.

- **Mac Intel antigo** (macOS 10.13 High Sierra até o 11 Big Sur): na página [Releases](../../releases/latest), baixe o `Crate-…-mac-intel-antigo.dmg`. A instalação é igual à do GIF; em macOS mais antigo o aviso da primeira vez se resolve clicando no Crate com o botão direito → "Abrir". Essa versão usa um motor mais antigo e não recebe atualizações de segurança dele, então use só se o Mac não aceitar a versão normal.

### Linux

1. Instale o Node.js LTS pelo gerenciador de pacotes da sua distro.
2. Baixe esta pasta e, no terminal, dentro dela, rode `./run.sh`.

## Como usar

### 1. Adicione sua pasta de samples

![Adicionando uma pasta](docs/adicionar-pasta.gif)

### 2. Filtre, busque e ouça

![Filtrando e ouvindo samples](docs/filtrar-e-ouvir.gif)

### 3. Empilhe samples em camadas e exporte um novo

![Camadas](docs/camadas.gif)

### Resumo dos comandos

- **+ Adicionar pasta:** escolha onde ficam seus samples, ou simplesmente arraste a pasta do Explorador para dentro da janela do Crate. Cada subpasta de primeiro nível vira um "pack".
- **Clique** numa linha para ouvir. **Setas** sobem e descem, **Espaço** pausa, **L** liga o loop, **F** favorita, **/** vai para a busca.
- **Arraste** uma linha para uma faixa da sua DAW.
- **Botão direito** numa linha mostra o arquivo na pasta.
- **Coleções:** digite um nome em **+ Nova coleção** e arraste samples para ela na barra lateral (ou use o campo **+ coleção** no rodapé). É uma pasta virtual: os arquivos não saem do lugar no disco.
- **Arrastar em lote:** arraste uma pasta, um pack, os favoritos ou uma coleção da barra lateral direto para a DAW. Pastas e packs vão como pasta; favoritos e coleções vão como lista de arquivos.
- **Camadas:** clique no **+** de uma linha (ou tecla **M**) para empilhar até 8 samples. Ajuste o volume de cada camada, ouça a mistura e use **Exportar WAV** para salvar um sample novo (por padrão na pasta `Crate Layers`, que entra na biblioteca).
- Os filtros se somam (busca + categoria + tom + BPM + pack). O botão **Limpar** zera tudo.
- **Reindexar pastas** atualiza a biblioteca depois de adicionar ou remover arquivos.

## Onde ficam os dados

O índice, os favoritos e as tags ficam em um arquivo `library.json`:

- no executável: na pasta de dados do usuário (`%APPDATA%\Crate` no Windows, `~/Library/Application Support/Crate` no Mac);
- rodando pelo código: na pasta `data` ao lado do app.

## Novidades de cada versão

Depois de cada atualização o Crate mostra uma janela com o que mudou. Para ver de novo, clique no número da versão no canto inferior esquerdo. O texto vem do arquivo `changelog.json`: ao lançar uma versão, acrescente uma entrada no topo dele.

## Gerar executáveis

```
npm install
npm run dist:win     # .exe portátil (rodar no Windows)
npm run dist:mac     # .dmg universal, Apple e Intel (precisa ser rodado em um Mac)
npm run dist:mac-antigo  # .dmg para Mac Intel com macOS 10.13 a 11 (Electron 26)
npm run dist:linux   # AppImage (rodar no Linux)
```

Os arquivos saem na pasta `dist`. Eles não são assinados, por isso o sistema mostra um aviso na primeira abertura.
