# Tynu LA Synth · MTynu64 (português)

**Um sintetizador aberto no espírito dos módulos LA do fim dos anos 80**, as máquinas por trás de uma geração de trilhas de jogos de aventura e RPG no PC. Tem parciais em pares, filtros que variam no tempo, modulação em anel e ataques curtos gerados (martelo, sopro, dedilhado, baqueta). Não usa **nenhuma ROM nem amostra gravada**: todo som é calculado na hora.

O mesmo motor roda em três lugares, com o mesmo som:
- **Web:** [`web/`](web/), em TypeScript e Web Audio. Veja a [demonstração ao vivo](https://masterrey.github.io/tynu-la-synth/).
- **C++:** [`core/`](core/), um só header em C++17, sem dependências.
- **Plugin VST3 e CLAP:** [`plugin/`](plugin/), feito com [DPF](https://github.com/DISTRHO/DPF), para qualquer DAW. Tem janela própria: visor, os 28 programas por família, knobs, a chave do estágio de saída LA e um teclado clicável ([imagem](docs/plugin.png)).

São 27 timbres e uma bateria de 15 peças. O MTynu64 é a família de som "LA" da engine de jogos [Tynu](https://tynuengine.com).

Ouça [`demo/amber-road.wav`](demo/amber-road.wav): "Amber Road", uma peça original de 50 segundos.

Uso, formato dos timbres e compilação estão no [README em inglês](README.md).


**Músicas:** a [página de demonstração](https://masterrey.github.io/tynu-la-synth/) toca 11 arquivos General MIDI de [`demo/songs/`](demo/songs/). São seis originais (Amber Road, Lantern Town, Crystal Caves, Harbor Dawn, Neon Chase e Rainy Library) e cinco clássicos em domínio público com arranjos próprios (Bach, Pachelbel, Beethoven, Grieg e Greensleeves). Ela também toca **os seus MIDIs**: abra um arquivo, arraste para a página, cole um link ou use `?midi=<url>`. O arquivo é lido no navegador e não é enviado a lugar nenhum.

## Licença e crédito

[Apache 2.0](LICENSE). Pode usar em produtos livres ou comerciais, modificar e redistribuir.

**Software precisa dar crédito.** Quem distribuir este código, ou software feito a partir dele (plugin, app, jogo, emulador), precisa levar o aviso do [`NOTICE`](NOTICE), **"Powered by Tynu"**. Ele vai nos créditos, na tela Sobre, na documentação ou onde ficam os avisos de terceiros (seção 4(d) da licença).

**A música é sua.** Sons e músicas feitos com o sintetizador não precisam de crédito, mas ele é sempre bem-vindo.

Este projeto não tem relação com a Roland Corporation. Não contém ROM, firmware nem amostras da Roland, e nada foi tirado de um emulador.
