# Plano: o MTynu64 II na engine, sem dados da Roland

Data: 15/12/2026. Ponto de partida: o II aprovado de ouvido (ESTUDO §9.17), com os 128 timbres e a bateria "igual" ao MT-32.

## 1. Objetivo

O II passa a ser **o** MTynu64. Ele substitui o v1 na engine, no player web, no C++ e no plugin. Nenhum jogo usa o v1 nem o modo GM, então nada precisa migrar.

Para isso, o II precisa:

1. **Deixar de usar dados medidos das amostras da Roland.** As tabelas PCM medidas da régua saem do produto e ficam só como régua local.
2. **Ganhar onde der.** As ondas que no MT-32 tentam soar reais passam a usar ataques curtos de um banco livre, gravados melhor que os de 1987. As ondas abstratas usam sons gerados por nós.
3. **Tocar ao vivo de verdade**, com a nota terminando quando o jogador solta, e não com a duração conhecida antes.
4. **Ter um banco próprio** de 128 timbres e um kit, desenhados por nós no formato de 246 bytes. Os timbres de fábrica nunca entram (ESTUDO §2).

O critério de ouvido muda de "igual ao MT-32" para **"melhor ou igual"**. Pequenas diferenças são bem-vindas: o som é nosso, não uma cópia.

## 2. Backup do estado aprovado

Antes de qualquer mudança:

- **Tag local `mtynu64-ii-igual-2026-12-15`** no commit 0ae8c21. Nunca sai desta máquina.
- **Cópia fora do repositório** em `F:\Projects\mtynu64-ii-backup\2026-12-15-igual\`:
  - um bundle do branch com a tag;
  - as ferramentas de medida e de páginas A/B;
  - os MIDIs dos jogos;
  - as páginas locais, incluindo a página ao vivo.

  O `LEIA-ME.md` da pasta explica como restaurar.

O estado aprovado continua tocável nas comparações: a página ao vivo pode carregar a versão da tag como um lado a mais ("II aprovado").

## 3. O que é nosso e o que sai

| Parte | Situação |
|---|---|
| Código (`voice.ts`, `timbre.ts`, o motor de `pcm.ts`) | Nosso, escrito do zero. Fica. |
| Curvas de comportamento (tempos, níveis, corte, keyfollow, bias, velocity) | Fatos medidos sobre o formato. Ficam. |
| Leitor de SysEx e memória do MT-32 | Interoperabilidade com o formato do manual. Fica. |
| Timbres de fábrica | Nunca estiveram no branch. Continuam fora. |
| `PCM_FRAMES` (frases rítmicas quadro a quadro) | Ressíntese da gravação. **Sai.** |
| `PCM_PEAKS`, `PCM_BANDS`, `PCM_ATTACK`, `PCM_LOOPENV`, `PCM_SHORTENV`, `BREATH`, `DRUM_MODES`, `DRUM_HIT`, `DRUM_DRIFT` e os ajustes por onda | Medidos das amostras. **Saem do produto** e viram régua local. |

## 4. Fontes das 128 ondas PCM

Cada número de onda (0–127) ganha **uma fonte** numa tabela nossa (`pcm-sources.ts`):

- **`sample`:** um ataque curto recortado do **GeneralUser GS**, o banco que já está na engine, de 30 a 80 ms. Onde a onda é sustentada, ganha um laço de poucos ciclos, como no MT-32. O corpo continua na síntese LA do timbre. Vale para as ondas "realistas":
  - piano, cravo, violões, slap, pizzicato e marimba;
  - sopros, metais, cordas, coral e orchestra hit;
  - os efeitos (pássaro, telefone, aplauso, mar).
- **`gen`:** um som gerado por código, como os ataques do v1 (martelo, sopro, palheta, baqueta). Vale para as ondas abstratas, que já são sintéticas no MT-32: pulsos, laços de poucos ciclos e ruídos.
- **Bateria:** as peças do kit vêm do kit do GeneralUser, com camadas de velocity. É onde o MT-32 mais soa datado e onde há mais a ganhar.
- **Frases rítmicas (ondas 120–127):** loops **compostos por nós**, sequenciados com as batidas do kit. Mesmo papel, outras batidas.

O **pacote de amostras** é gerado por um script determinístico a partir do `.sf2`:

- formato: mono, 32 kHz, comprimido (IMA-ADPCM ou Ogg; escolher pelo tamanho e pelo custo de decodificar);
- tamanho estimado: 100 a 300 KB;
- entra junto o crédito e a licença do GeneralUser.

A escolha da amostra de cada onda é **nossa, de ouvido**: a amostra que serve ao papel daquela onda no timbre. Não é medida contra a onda da Roland.

## 5. Decisões do usuário (antes da fase P2)

- **D1. Áudio gravado no som LA.** O PLANO-SOM (M12-1) libera só amostras geradas pela Tynu, e a decisão 6 deixa o áudio gravado de fora. Esta proposta abre exceção para o pacote de ataques do LA.
- **D2. Tamanho e entrega.** O pacote estoura os 64 KB de PCM por jogo. Duas opções:
  - pacote compartilhado, baixado uma vez e guardado em cache (recomendado);
  - aumentar o orçamento.
- **D3. Origem das amostras.** A licença do GeneralUser permite modificar e usar comercialmente, mas o autor não garante 100% a origem das amostras (PLANO-MT32). Aceitar o risco ou escolher outro banco livre para as ondas mais expostas.
**Decididas em 15/12/2026:** o usuário aceitou D1, D2 (pacote compartilhado em cache) e D3 (GeneralUser, com crédito e licença no pacote).

- **D4. Nome.** Fica **MTynu64**, versão 2.0; o v1 sai. "MTynu32" fica perto demais da marca MT-32. "TynuFM" não descreve o v1, que é subtrativo; o FM já é a família "tynu".

## 6. Fases

| Fase | Entrega | Como aceitar |
|---|---|---|
| P0 | **Separar a régua.** As tabelas medidas vão para um módulo só local (no gitignore), que as ferramentas carregam quando existe. O `pcm.ts` do branch fica só com o motor e a tabela de fontes. | O som com a régua local carregada sai idêntico ao da tag (teste de bytes). Sem ela, toca o substituto. |
| P1 | **Voz contínua.** A voz renderiza em blocos e recebe o "soltar" na hora. O `renderNote` vira um envoltório dela. | Diferença zero contra o `renderNote` da tag, em todos os timbres e na bateria. |
| P2 | **Pacote de amostras e tabela de fontes** das 128 ondas, com o script de recorte. | Rodadas de ouvido por onda e por timbre: "melhor ou igual". |
| P3 | **Bateria e frases rítmicas** com o kit livre e loops nossos. | Rodada de ouvido do kit e das músicas. |
| P4 | **Banco próprio** de 128 timbres e um kit no formato de 246 bytes, com o papel de cada programa do MT-32. Os 69 timbres do v1 servem de ponto de partida. | Página ao vivo com as músicas: A = II aprovado (régua local), B = banco novo, C = MT-32. |
| P5 | **Reverb e saída:** reverb nosso, estéreo, com os 4 modos. Saída limpa por padrão; o estágio "retro" de 11 bits do v1 vira opção. | Tempo de cauda por modo; ouvido. |
| P6 | **Engine:** a família `mtynu64` do `packages/audio` toca pelo II, com SysEx nas músicas pela memória de MT-32, em AudioWorklet ou workers. O editor e o seletor de instrumentos acompanham. | `npm run typecheck`, `npm test`, `npm run build` e `npm run lint`; fps e CPU no celular. |
| P7 | **C++, plugin e release** do tynu-la-synth com o II, e o v1 removido. | Paridade TS e C++, como no v1. Push e release só com o OK do usuário. |

P0 e P1 não mudam o som e podem começar já. P2 em diante depende das decisões D1 a D3.

**P0 feita (15/12/2026).** O `pcm.ts` ficou só com o gerador e tabelas vazias (de 250 KB para 36 KB). Os números medidos foram para `src/local/pcm-ruler.ts` e `src/local/pcm-frames.ts`, e os `tools/measure/pcm-*.json` saíram do git; tudo isso está no `.gitignore`.
- **Com a régua carregada:** 632 renders (os 158 timbres, melódicos e de bateria, em 3 notas e 2 velocidades) saem idênticos aos da tag, com diferença máxima 0 amostra a amostra.
- **Sem a régua:** toda onda PCM toca um substituto neutro, desenhado aqui. Ele serve só para o motor rodar até a P2.

**P1 feita (15/12/2026).** A nota ao vivo é a `NoteVoice` (`voice.ts`), e o `renderNote` virou um envoltório dela.
- **Como funciona:** `render()` em blocos de qualquer tamanho; `release()` na hora em que a tecla sobe, que um timbre sem sustain ignora, como foi medido; `bend` em semitons, lido a cada 32 amostras; `done` quando a voz já foi solta e ficou abaixo de −80 dB por 50 ms.
- **Contra a tag, com a régua:** os 632 renders saem idênticos. Mais 316 renders em blocos de 1 a 333 amostras, com a tecla subindo no meio de um bloco e o bend ao vivo, também com diferença 0.
- **Caudas longas:** depois de soltar, a voz leva em mediana 1,7 s para terminar. Sinos e loops, como WaterBells, Soundtrack e OneNoteJam, demoram mais de propósito: o envelope deles é longo. Na engine, o roubo de vozes cuida disso.
- **Testes:** `v2/tests/note-voice.test.ts`, com timbres montados no próprio teste, sem dado de fábrica nem régua.

**P2 aprovada (16/12/2026), depois de sete rodadas de ouvido onda por onda.** Nas 36 ondas, a amostra ficou melhor ou igual à onda do II aprovado.
- **Tabela de fontes:** `src/pcm-sources.ts` cobre as 34 ondas melódicas (20–53) e os dois laços que os timbres usam (105, 106). Na maioria, é um sample do GeneralUser no programa GM do mesmo instrumento. A bateria e as frases continuam no substituto ou na régua até a P3.
- **Pacote:** `tools/pack/build-pcm-pack.ts` monta `pack/mtynu64-pcm.bin` a partir do `.sf2`, com a licença do GeneralUser ao lado. Cada sample vem com o laço que já tem no GeneralUser, a no máximo 32 kHz. Cada onda vai no menor codec que a mantém limpa: IMA-ADPCM (4 bits) com 40 dB de relação sinal/ruído ou mais; senão "dp8" (resíduo de predição em 8 bits, por blocos com escala), com 45 dB ou mais; senão 16 bits. Ondas iguais dividem os mesmos dados (28 e 48, o pan flute). São 35 ondas e 570 KB (eram 1,14 MB em 16 bits).
- **Motor:** `pcm-pack.ts` lê o pacote. O `SampleVoice` toca o sample com interpolação Hermite e, acima da taxa própria, lê cópias filtradas (sem aliasing). A 53 (Stainless Steel) é feita ao vivo pelo `AirVoice`: ruído filtrado sem laço, sem emenda. Sem pacote, o som segue idêntico à tag (632 renders, diferença 0).
- **Nível e queda:** `tools/pack/level-match.ts` iguala o volume de cada sample ao da onda no II aprovado e mede a queda dela ao longo da nota (`fade`). A queda corre no tempo da própria onda, então numa nota aguda ela acaba antes, como uma onda PCM. Um laço nunca sobe acima do ataque, para não levantar o ruído da gravação.
- **Ajustes de ouvido por onda:** `lp` (passa-baixa gravado no sample), `trim` (dB), `tune` (semitons, para o parcial forte de um sino cair na nota), `root`, `with` (camadas do SoundFont) e `once`.
- **Fica para a P4:** a aspereza do Tube Bell vem do próprio timbre de fábrica: ring mod nas parciais sintéticas. Ela existe no aprovado e no MT-32.
- **Pendente:** se o tamanho voltar a pesar com a bateria (P3), dá para encurtar os laços longos, como piano, tímpano e violino: depois da queda medida eles tocam a 30 dB ou mais abaixo do ataque.

**P3, bateria, aprovada (16/12/2026).** Nas 22 ondas do kit, a amostra ficou melhor que a onda do II aprovado.
- **Fonte:** o kit "Standard" do GeneralUser (banco 128, programa 0). Cada onda pega a peça do kit na tecla GM correspondente (`kit` e `key` em `pcm-sources.ts`) e toca na altura que o kit dá a essa tecla, na nota em que o timbre de bateria a toca (`root`, quase sempre 60). Peças que o MT-32 toca em duas alturas, como tons, congas, timbales, agogôs e bongôs, usam uma amostra só, mais grave ou mais aguda conforme a peça.
- **Timbres melódicos de bateria:** as ondas 0 a 11 são as 54 a 65 (`drumAlias`), então Taiko, Deep Snare, Cymbal, MelodicTom e Elec Perc seguem o kit.
- **Pratos:** `len` corta a amostra do crash em 0,8 s e a do ride em 1,6 s, onde o aprovado já está 30 dB abaixo. A onda 61, o laço do crash, fica com 2,5 s.
- **Codec:** pratos e chimbais são quase só ruído, que esconde o ruído do codec; na bateria, o dp8 vale a partir de 38 dB.
- **Pacote:** 57 ondas, 943 KB.
- **Castanholas (onda 17):** a amostra do kit ficou pior ("volta"). Fica sem fonte até a P4; a régua não pode ir para o produto.
- **Falta na P3:** as frases rítmicas (120 a 127), que viram loops compostos por nós.

**Reverb ligado por padrão (16/12/2026, pedido do usuário).** No MT-32 o reverb está sempre ligado e é ele que abre o som em estéreo. `src/reverb.ts` é um reverb nosso: entra mono e sai estéreo, numa rede de 8 linhas de atraso com realimentação Householder e amortecimento, depois de um difusor curto; o modo "tap delay" é um eco pingue-pongue. Os controles são os do formato (SysEx 10 00 01–03): modo (sala, salão, placa, tap delay), tempo 0–7 e nível 0–7. Ao ligar, vale sala, tempo 5, nível 3, como no MT-32. Rodada 1 ("o do MT-32 parece que tem um surround"): medido na referência local, a cauda do MT-32 sai sem nada em comum entre esquerda e direita (correlação perto de 0), longa e baixa (sala no tempo 5: 4,2 s, 14 dB abaixo do som seco no nível 3). O nosso agora segue esses tempos (RT60 por modo e tempo), os degraus de nível e a energia de cada modo. As saídas esquerda e direita são duas linhas ortogonais da rede, cada uma com o próprio allpass, e o grave abaixo de 150 Hz não entra na cauda (correlação 0,05). No tap delay, o eco vem na esquerda e depois na direita, com o dobro do atraso, como no formato.
- **Aprovado de ouvido (16/12/2026):** "ficou bom".
- **Ainda não tem:** a chave de reverb por parte e por peça da bateria; o pan das partes; e o espalhamento do som seco, já que no MT-32 os timbres de estrutura PCM + PCM saem com pouca coisa em comum entre os lados (correlação 0,06 a 0,5).

**Histórico do git.** Os commits anteriores a este, inclusive a tag, ainda têm as tabelas medidas. O branch nunca foi enviado. Para publicar, na P7, o código vai num histórico novo (squash a partir deste estado), sem esses commits.

## 7. Riscos

- **Fidelidade nas ondas PCM.** Sem as tabelas medidas, os timbres com PCM mudam. O critério "melhor ou igual" e a régua local dizem quanto.
- **CPU.** O II pesa bem mais que o v1. Na página ao vivo, já precisou de workers e de 6 s de antecedência. No celular, a P6 mede antes de ligar.
- **Origem das amostras do GeneralUser** (D3).
- **O estado aprovado** fica preservado na tag e no backup. Nada desta lista apaga ou reescreve aquele commit.

### Estéreo do MT-32 (16/12/2026)

Pedido: "no mt 32 é super estéreo, cada nota vai pra um lado". Medido no MT-32 de referência (fatos do formato):

- **8 lugares, nenhum no meio.** Com um timbre mono e com a bateria, o pan cai em 8 lugares, dois valores de panpot por lugar: 6 e 7 um pouco à direita (−2,5 dB), 8 e 9 um pouco à esquerda (+2,5), depois ±8, ±15,6 e os extremos. Por isso toda nota fica um pouco para um lado.
- **CC10 ao contrário do GM:** 127 é esquerda.
- **Bateria espalhada:** cada tecla tem seu panpot no rhythm setup (congas, bongôs e agogôs de um lado, tons atravessando).
- **Partes ao ligar:** panpots 9, 7, 9, 5, 11, 1, 14 nas partes 1 a 7.
- **Estruturas "estéreo" (8 e 9):** o par sai em dois lados (Str Sect 1, Brs Sect 1, Fantasy: lados 0,14 a 0,55 parecidos). Par misturado ou com ring é um som só, num lugar.

Feito: `src/mix.ts` (lei de potência constante, que cai nos degraus medidos a ~1,5 dB; `panPlace`; panpots padrão; CC10) e `renderNoteStereo` em `src/voice.ts`: o par estéreo vai 5 panpots à direita (1º parcial) e à esquerda (2º) do lugar da nota, o que melhor reproduz as quatro medições. O render mono segue idêntico à tag. O timbre de fábrica e o rhythm setup do MT-32 não vão para o produto: o padrão do produto terá o seu próprio espalhamento de bateria (P5/P6).

**Aprovado de ouvido (16/12/2026):** "ficou bom".

### P3 fechada: frases rítmicas aprovadas (16/12/2026)

As ondas 120 a 127 são grooves nossos (`gen: "phrase"`, PhraseVoice em `src/pcm.ts`), tocados ao vivo com as peças do kit do pacote, no comprimento das frases do MT-32 (2,05 s; a 125, 2,56 s), seguindo a nota como uma onda PCM. O pacote não cresceu. Escuta: as oito "melhor". Com isso a P3 (bateria, frases, reverb e estéreo) está fechada.

### P4, rascunho 1 do banco próprio (16/12/2026)

- **Como desenhamos:** `src/bank/design.ts` escreve um timbre em unidades nossas (segundos, semitons, níveis de envelope) e gera os 246 bytes, invertendo as curvas medidas do motor (tempo, release, nível). Ele recusa um parcial PCM numa estrutura sintética e vice-versa.
- **O banco:** `src/bank/bank.ts` tem os 128 programas no papel de cada número do MT-32, mais o kit nas teclas GM. Nada vem de timbre de fábrica.
- **Lição das ondas:** como no MT-32, quase toda onda do pacote é um ataque que some em menos de 1 s; só 34, 37, 43, 49, 50, 51, 52, 105 e 106 sustentam. Por isso os instrumentos "reais" são LA: o ataque PCM por cima de um corpo sintético (serra ou quadrada, com filtro e vibrato) que segura a nota.
- **Ajuste por espectro (no lugar da escuta um por um, a pedido do usuário):** `tools/bank/fit-bank.ts` (local: precisa da régua e dos timbres de fábrica, só como som de referência) compara o espectrograma do nosso timbre com o som do II aprovado no mesmo papel, em C3, C4 e C5 (36 faixas de 50 Hz a 14 kHz, nota de 1,2 s mais 0,6 s de cauda, o ataque com peso dobrado), e move nível, envelope, filtro e oitava dos NOSSOS parciais, sem trocar ondas nem estrutura, até a diferença parar de cair. Grava só os nossos valores em `src/bank/fit.ts`; volume vem junto. Onde um par não alcança, o par é dobrado (`doubled`).
- **Resultado:** a diferença média caiu de 13,7 para 7,2 dB por faixa. Ficam acima de 13 dB, onde a nossa estrutura é diferente demais da de referência: Tubular Bell, Cymbal, One Note Jam, Water Bells, Jungle, Shakuhachi, Harp.
- **Kit:** os números de timbre de ritmo 64–93 mantêm o papel que têm no MT-32 (`KIT_ROLE`, medido no rhythm setup), para que uma música que monta o kit por número ache o tambor certo; as teclas restantes vão de 94 em diante. Pan do kit é nosso.
- **Equilíbrio de agudos (o usuário achou os metais estridentes):** `tools/bank/fit-tilt.ts` é a segunda etapa: leva a parcela de energia acima de 2,5 kHz (C3, C4, C5; velocidades 80 e 115; nota inteira) de cada programa à do II aprovado, baixando ou subindo o corte dos parciais sintéticos juntos e mantendo o volume (±1 dB). Só fica onde ajuda. Programas mais agudos que o aprovado (>1,5 dB): de 72 para 15; os metais e saxes ficaram a ±1 dB. Os 15 que sobram são quase todos só PCM (cravos, slap, pizzicato, tímpano), onde o filtro não age.
- **Aceite:** sem rodada de escuta programa a programa; o usuário ouve as músicas quando quiser e aponta o que soar errado.
- **Página:** `?p2=1&p4=1` mostra um cartão por programa (A = aprovado com o timbre de fábrica, B = nosso, C = MT-32) e o kit; a caixa "B com o banco novo" troca o banco do B também nas músicas.


### P4 aprovada (16/12/2026)

O usuário ouviu nas músicas e aprovou ("ficou bom") depois de três ajustes pedidos: metais menos estridentes (equilíbrio de agudos), Slap com corpo sintético e Slap 2 mais suave (estalo mais baixo, corpo dobrado, mesmo volume).

### P5 feita (16/12/2026)

O reverb com os 4 modos e o estéreo já tinham saído na P3. Falta da P5 era a saída: `src/output.ts` (`OutputStage`) é limpa por padrão, e a opção `retro` liga o estágio que o v1 sempre teve (`LA_CHARACTER` de `web/src/la.ts`): dois passa-baixas de 13,5 kHz (Q 0,6) e saturação suave em degraus de 11 bits. Teste em `tests/output.test.ts`; a página local tem a caixa "saída retrô do v1". Próximo passo: P6, ligar o II na engine.

### P6, passo 1: motor leve (16/12/2026)

Medido antes de ligar na engine: uma nota de 1,5 s custava 79 ms para calcular (média de 8 programas, Node, PC). Com 16 notas juntas isso passa de um núcleo inteiro, e o Tynu precisa rodar leve no celular. Agora custa 8,9 ms (8,9 vezes menos), sem mudança audível:
- `logLerp` guarda os resultados (era um `map` por amostra); cada segmento de envelope calcula o seu tempo uma vez.
- Envelopes, vibrato e altura andam a cada 4 amostras (8 kHz); o volume rampa entre esses pontos.
- O oscilador aditivo: o ângulo vira um ponteiro que gira (sem seno e cosseno por amostra); sem a oitava de baixo, soma só os harmônicos; a rampa entre blocos sai de duas somas, sem reescrever o vetor; um bloco com as mesmas entradas do anterior não recalcula nada; os pesos dos harmônicos e o formato do filtro (por ressonância) vêm de tabelas; harmônicos abaixo de −60 dB não entram.
- **Conferência contra a tag (632 renders):** volume a cada 20 ms dentro de 0,2 dB, nível total dentro de 0,01 dB. O espectro difere no máximo −25 dB abaixo do sinal (Honkytonk), por fase de batimento entre parciais desafinados, não por timbre.

### P6, passo 2: ligado na engine (16/12/2026)

Na VoxelAiEngine (`packages/audio`), ainda sem commit: ids `mt2-0..127` e `mt2-drums` (onda `mt2`), cópia de tempo de
execução do motor em `src/mt2/`, pacote `public/audio/mtynu64-pcm.bin` baixado só por jogos que usam o II e exportado só
com eles. Cada nota diferente de uma música é renderizada inteira num Web Worker antes da música tocar e fica guardada
como um AudioBuffer (limite de 32 MB); tocar custa um só nó de áudio por nota. Os nomes do banco ficaram num arquivo
próprio (`bank-names.ts`) para a página principal listar programas sem carregar o sintetizador.

Peso, mesma música de 8 s (pad, melodia e bateria), Chrome no desktop:

| | v1 (LA) | GM (GeneralUser) | II |
|---|---|---|---|
| Download | 0 | 32 MB | 0,94 MB + worker 26 KB gz |
| Preparo | 0 | ~120 ms | ~0,5 s no worker (página livre) |
| Áudio tocando (8 s) | 750 ms | 530 ms | 125 ms |
| Nós de áudio | 698 | 636 | 209 |
| Memória | ~1 MB | ~35 MB | ~12 MB |

Volume igualado pela mediana do audio-bank-check: programas -24,4 dB (v1 -23,9, GM -25), bateria -22 dB (GM -22,4).
Falta: ouvir no editor e medir num celular.

### P7: C++ e plugin (18/12/2026)

O motor II foi portado linha a linha para C++ em `core/` (`timbre.hpp`, `pcm-pack.hpp`, `pcm.hpp`, `voice.hpp`,
`reverb.hpp`, `mtynu64.hpp`); o banco sai de `v2/tools/export-cpp.ts` em `core/mtynu64-data.hpp` (128 programas,
kit, nomes, fontes PCM e um mapa GM nosso). O v1 saiu do C++ (`core/patches.hpp`, `check-attacks`). O `Synth` tem
16 canais (kit no 10), 32 vozes, CC7/11/10/64, RPN 0, SysEx de reverb e reamostragem de 32 kHz para a taxa do host.

Programa 124 Bird soava mudo: o ajuste por espectro (`FIT_PROGRAMS[124]`) o deixava num estalo de 12 ms. Foi
redesenhado (dois quadrados a uma quinta, chilreio e trinado) e fica fora do ajuste. Na engine, `mt-bird` pode voltar
a 124 depois de copiar o `bank-data.ts` novo.

Paridade (`tests/dump-voices.cpp` × `tests/check-voices.ts`): 693 renderizações, 17,2 min de áudio, maior diferença
7,45e-9. `scripts/build-windows.cmd` faz VST3, CLAP e standalone com o pacote embutido, e os testes de fábrica, host
CLAP (15 programas e `demo/amber-road.mid`) e janela passam. Falta: squash, push e release, só com o OK do usuário;
o player web (`web/`) ainda é o v1.

### P7, passo 2: web e zip (19/12/2026)

O player web e a demonstração tocam pelo II: `v2/src/synth.ts` é o `Synth` do C++ em TypeScript (a paridade inclui uma
sequência MIDI inteira, diferença máxima 6e-8), num AudioWorklet (`web/src/worklet.ts`) a 32 kHz, com o pacote
carregado no primeiro clique. Página: ~40 KB de script gzip + 0,94 MB do pacote; Castle Gate custa ~11% de um núcleo
no PC e soa igual ao `render-midi` (−21,6 dB RMS). O v1 saiu do web (`data/`, `la.ts`, `gen-patches.mjs`,
`tests/compare.html`). `scripts/package-windows.cmd` monta o zip da release com `NOTICE`, `LICENSE` e a licença do
GeneralUser GS (e confere que estão lá). Falta: medir num celular.
