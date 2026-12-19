# Tynu LA Synth · MTynu64 II (português)

**Um sintetizador aberto no espírito dos módulos LA do fim dos anos 80**, as máquinas por trás de uma geração de trilhas de jogos de aventura e RPG no PC. A versão 2 roda o **MTynu64 II**: timbres no formato de 246 bytes do próprio MT-32 (quatro parciais em pares, estruturas 1 a 13, modulação em anel, filtros e amplificadores que variam no tempo), tocados por um motor aditivo com o filtro embutido nos harmônicos. Ataques e loops PCM curtos vêm do banco livre [GeneralUser GS](https://schristiancollins.com/generaluser.php). Não usa **nenhuma ROM, amostra ou timbre de fábrica da Roland**.

Onde roda:
- **Plugin VST3, CLAP e programa standalone para Windows:** [`plugin/`](plugin/), feito com [DPF](https://github.com/DISTRHO/DPF). Tem janela própria: os 128 programas por família, knobs, modo de reverb, a chave da saída retrô, a chave de programas MIDI (MT-32 ou GM) e um teclado clicável ([imagem](docs/plugin.png)). Sem DAW, use o `Tynu LA Synth.exe` (no zip das [releases](https://github.com/masterrey/tynu-la-synth/releases) ou em `build\standalone\`).
- **C++:** [`core/`](core/), só headers em C++17, sem dependências, com o pacote de amostras embutido no plugin e no `render-midi`.
- **TypeScript:** [`v2/src/`](v2/src/), a referência que o C++ segue bit a bit (693 renderizações comparadas, diferença máxima abaixo de 1e-8).
- **Web:** [`web/`](web/), num AudioWorklet, e a [demonstração ao vivo](https://masterrey.github.io/tynu-la-synth/). A página carrega uns 40 KB de script (gzip) e o pacote de amostras de 0,9 MB.

São 128 programas no arranjo do MT-32 e uma bateria de 47 peças, o mapa de bateria General MIDI inteiro (notas 35 a 81), sempre no canal 10. As trocas de programa são lidas na numeração do MT-32 ou por um mapa General MIDI (escolha nossa do programa mais próximo). Músicas de MT-32 tocam como foram escritas: numeração, as 8 posições de pan, a configuração da bateria e o SysEx de reverb são seguidos. Timbres próprios que um jogo envia por SysEx não são reproduzidos.

A versão 2 é um motor novo: o plugin mantém os IDs, então os hosts o veem como atualização, mas projetos salvos na 1.x não vão soar igual.

O MTynu64 é a família de som "LA" da engine de jogos [Tynu](https://tynuengine.com).

Ouça [`demo/amber-road.wav`](demo/amber-road.wav): "Amber Road", uma peça original de 50 segundos (gravada pelo `render-midi`).

Uso, formato dos timbres e compilação estão no [README em inglês](README.md).


**Músicas:** a [página de demonstração](https://masterrey.github.io/tynu-la-synth/) toca 12 arquivos MIDI de [`demo/songs/`](demo/songs/). São sete originais: Amber Road, Castle Gate (uma fanfarra escrita para MT-32, com a numeração e o SysEx dele), Lantern Town, Crystal Caves, Harbor Dawn, Neon Chase e Rainy Library. Os outros são cinco clássicos em domínio público com arranjos próprios (Bach, Pachelbel, Beethoven, Grieg e Greensleeves). Ela também toca **os seus MIDIs**: abra um arquivo, arraste para a página, cole um link ou use `?midi=<url>`. O arquivo é lido no navegador e não é enviado a lugar nenhum.

## Licença e crédito

[Apache 2.0](LICENSE). Pode usar em produtos livres ou comerciais, modificar e redistribuir.

**Software precisa dar crédito.** Quem distribuir este código, ou software feito a partir dele (plugin, app, jogo, emulador), precisa levar o aviso do [`NOTICE`](NOTICE), **"Powered by Tynu"**. Ele vai nos créditos, na tela Sobre, na documentação ou onde ficam os avisos de terceiros (seção 4(d) da licença).

**Amostras.** As ondas PCM vêm do [GeneralUser GS](https://schristiancollins.com/generaluser.php), de S. Christian Collins, sob a licença dele ([`v2/pack/GeneralUser-GS-LICENSE.txt`](v2/pack/GeneralUser-GS-LICENSE.txt)), que permite uso em software e música, livre ou comercial.

**A música é sua.** Sons e músicas feitos com o sintetizador não precisam de crédito, mas ele é sempre bem-vindo.

Este projeto não tem relação com a Roland Corporation. Não contém ROM, firmware, amostras nem timbres de fábrica da Roland, e nenhuma saída de emulador foi amostrada ou distribuída.
