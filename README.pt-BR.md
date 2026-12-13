# Tynu LA Synth · MTynu64 (português)

**Um sintetizador aberto no espírito dos módulos LA do fim dos anos 80**, as máquinas por trás de uma geração de trilhas de jogos de aventura e RPG no PC. Tem parciais em pares, filtros que variam no tempo, modulação em anel e ataques curtos gerados (martelo, sopro, dedilhado, baqueta). Não usa **nenhuma ROM nem amostra gravada**: todo som é calculado na hora.

O mesmo motor roda em três lugares, com o mesmo som:
- **Web:** [`web/`](web/), em TypeScript e Web Audio. Veja a [demonstração ao vivo](https://masterrey.github.io/tynu-la-synth/).
- **C++:** [`core/`](core/), um só header em C++17, sem dependências.
- **Plugin VST3 e CLAP:** [`plugin/`](plugin/), feito com [DPF](https://github.com/DISTRHO/DPF), para qualquer DAW. Tem janela própria: visor, os 70 programas por família, knobs, a chave do estágio de saída LA, a chave de programas MIDI (número do plugin, GM ou MT-32) e um teclado clicável ([imagem](docs/plugin.png)). Sem DAW, use o `Tynu LA Synth.exe` (no zip das [releases](https://github.com/masterrey/tynu-la-synth/releases) ou em `build\standalone\`): é o mesmo sintetizador como programa, tocando pela saída de áudio padrão do Windows e ouvindo teclados MIDI.

São 69 timbres e uma bateria de 47 peças, o mapa de bateria General MIDI inteiro (notas 35 a 81). Toda família de instrumentos do General MIDI e do MT-32 tem um timbre: pianos, órgãos, sopros, metais, cordas, violões e guitarras, instrumentos étnicos (cítara, koto, banjo, gaita de foles) e efeitos (mar, vento, helicóptero, tiro, passarinho, telefone, aplausos).

**Modo MT-32.** Músicas feitas para o Roland MT-32 numeram os instrumentos do jeito dele. No modo MT-32, cada troca de programa escolhe o timbre do MTynu64 mais próximo daquele timbre de fábrica do MT-32. As tabelas ficam em [`data/programs.json`](data/programs.json). O modo funciona no player web, no `render-midi` (`--mt32` ou `--gm`) e no plugin. Ele liga sozinho quando o arquivo manda SysEx de MT-32. Timbres próprios que um jogo envia por SysEx não são reproduzidos.

O MTynu64 é a família de som "LA" da engine de jogos [Tynu](https://tynuengine.com).

Ouça [`demo/amber-road.wav`](demo/amber-road.wav): "Amber Road", uma peça original de 50 segundos.

Uso, formato dos timbres e compilação estão no [README em inglês](README.md).


**Músicas:** a [página de demonstração](https://masterrey.github.io/tynu-la-synth/) toca 12 arquivos MIDI de [`demo/songs/`](demo/songs/). São sete originais: Amber Road, Castle Gate (uma fanfarra escrita para MT-32, com a numeração e o SysEx dele), Lantern Town, Crystal Caves, Harbor Dawn, Neon Chase e Rainy Library. Os outros são cinco clássicos em domínio público com arranjos próprios (Bach, Pachelbel, Beethoven, Grieg e Greensleeves). Ela também toca **os seus MIDIs**: abra um arquivo, arraste para a página, cole um link ou use `?midi=<url>`. O arquivo é lido no navegador e não é enviado a lugar nenhum.

## Licença e crédito

[Apache 2.0](LICENSE). Pode usar em produtos livres ou comerciais, modificar e redistribuir.

**Software precisa dar crédito.** Quem distribuir este código, ou software feito a partir dele (plugin, app, jogo, emulador), precisa levar o aviso do [`NOTICE`](NOTICE), **"Powered by Tynu"**. Ele vai nos créditos, na tela Sobre, na documentação ou onde ficam os avisos de terceiros (seção 4(d) da licença).

**A música é sua.** Sons e músicas feitos com o sintetizador não precisam de crédito, mas ele é sempre bem-vindo.

Este projeto não tem relação com a Roland Corporation. Não contém ROM, firmware nem amostras da Roland, e nada foi tirado de um emulador.
