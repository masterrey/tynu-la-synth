# MTynu64 II — estudo e plano (14/12/2026)

Uma versão nova do sintetizador, ao lado da atual. **Nada do que já existe muda.** O MTynu64 v1, com os 69 timbres, o plugin 1.2, a página e a engine, segue igual. O MTynu64 II vive em `v2/`, no branch `mtynu64-ii`.

## 1. Objetivo

O v1 imita o *som* de uma máquina LA com patches próprios e simples: até 4 parciais, envelopes em pontos e filtro em oitavas. Não lê o formato de timbre do MT-32. Por isso, um jogo que manda os próprios timbres por SysEx toca com os nossos timbres de fábrica. Isso vale para muitos jogos de aventura dos anos 80 e 90.

O MTynu64 II tem três objetivos:

1. **Timbres por SysEx (o foco).** O modelo de parâmetros é o do MT-32: o timbre de 246 bytes, as 13 estruturas e a memória endereçável. Um timbre que um jogo envia carrega tal como veio.
2. **Fidelidade por programa.** Os nossos timbres de fábrica são desenhados nesse formato e medidos contra uma referência local, programa a programa.
3. **Recursos LA que faltam no v1:**
   - envelope de pitch (TVP) e LFO de pitch;
   - keyfollow de pitch, de filtro e de tempo;
   - bias de nível e de filtro;
   - sensibilidade de velocity no tempo;
   - pares em estéreo;
   - ondas PCM substituídas por sons gerados.

## 2. Regras deste trabalho

- **O código é nosso, escrito do zero.** O protótipo antigo (`Documentos/mt32-synth`) é um port do Munt, que usa a licença LGPL. Ele serve só como **régua de caixa-preta**: mandamos SysEx, medimos o som que sai e anotamos números. Nenhuma linha é copiada dele.
- **Dados da Roland nunca entram no produto:**
  - as ROMs;
  - as 128 ondas PCM;
  - os timbres de fábrica (parâmetros tirados da ROM de controle);
  - qualquer saída do emulador.

  Medições (números como "o tempo 50 leva 0,28 s") são fatos sobre o comportamento e podem ficar registradas.
- **O que um usuário ou jogo manda por SysEx é dado dele.** O II só interpreta esses dados. Onde um timbre aponta para uma onda PCM, toca o nosso substituto gerado.

## 3. O formato que o II lê

Os layouts e tamanhos abaixo são os do manual do MT-32. Também estão registrados em `Documentos/mt32-synth/DOCUMENTACAO.md` §3 e §5.

- **Timbre (246 bytes):**
  - parte comum: nome (10 bytes), estrutura 1-2, estrutura 3-4, máscara de parciais e sem-sustain;
  - mais 4 parciais de 58 bytes cada, com WG (8 bytes), envelope de pitch (12), LFO (3), TVF (18) e TVA (17).
- **Estruturas (13):** dizem se cada parcial de um par é sintético ou PCM (bit 1 = primeiro parcial, bit 0 = segundo; conferido na régua). Também dizem como o par se combina: soma, ring mais soma, só ring, ou os dois lados do estéreo.
- **Memória SysEx:** cada mensagem DT1 é `F0 41 dev 16 12 addr(3) data… checksum F7`.

| Endereço | Região | Tamanho |
|---|---|---|
| `03 00 00` | patch temporário das partes 1-8 | 16 B cada |
| `03 01 10` | ritmo (notas 24-108) | 4 B cada |
| `04 00 00` | timbre temporário das partes 1-8 | 246 B cada |
| `05 00 00` | memória de patches (128) | 8 B cada |
| `08 00 00` | memória de timbres (banco M, 64) | 256 B cada |
| `10 00 00` | sistema: afinação, reverb, reserva, canais, volume | 23 B |
| `20 00 00` | display (texto) | — |
| `7F 00 00` | reset | — |

## 4. O que a régua mostrou (medições, 14/12/2026)

Tudo foi medido com um parcial quadrado ou serra em C4, sem reverb. Os scripts estão em `v2/tools/measure/` e os números em `calib.json`.

| Parâmetro | Resultado |
|---|---|
| Tempo de ataque TVA (0→100, até 90%) | 5: 6 ms · 10: 10 ms · 20: 22 ms · 30: 50 ms · 40: 0,12 s · 50: 0,28 s · 60: 0,66 s · 70: 1,6 s · 80: 3,7 s · 90: 8,9 s · 100: 11,5 s. Cerca de ×2,4 a cada 10. |
| Decaimento TVA (100→0, até −20 dB) | 10: 6 ms · 30: 28 ms · 50: 0,15 s · 60: 0,37 s · 70: 0,89 s · 80: 2,1 s · 90: 4,9 s |
| Release TVA (até −20 dB) | 10: 2 ms · 30: 12 ms · 50: 70 ms · 60: 0,17 s · 70: 0,39 s · 80: 0,91 s · 90: 2,1 s |
| Nível TVA (dB) | 100: 0 · 90: −2,3 · 80: −4,5 · 70: −7,5 · 60: −10,5 · 50: −14,3 · 40: −18,8 · 30: −24,8 · 20: −32,7 · 10: −46,3 |
| Sensibilidade de velocity TVA | **50 é neutro**; 100 dá 0 / −8 / −19 / −28 dB nas velocidades 127 / 100 / 64 / 32; abaixo de 50 inverte. |
| Bias TVA | O nível de bias 12 é "sem bias", e 0 atenua ao máximo. |
| Cutoff TVF (keyfollow 1:1, serra C4) | Cerca de uma oitava a cada 10 unidades. Com 100 ainda corta (h8 a −28 dB, h16 a −49 dB do fundamental). Com 70, o corte fica perto do h2; com 50, o fundamental já cai. A queda é muito mais íngreme que a de um filtro de 2 polos. |
| Profundidade do envelope TVF | Com cutoff 50: o ed 25 abre cerca de 1 oitava, o 50 cerca de 1,5 e o 100 cerca de 2,5. |
| Ressonância | Pico modesto em volta do corte: +12 a +18 dB no harmônico do corte com re 30. |
| Profundidade do envelope de pitch | Dobra a cada passo: d1 vai a ±0,1 semitom, d3 a ±0,4, d5 a ±1,6 e d10 a cerca de ±4 oitavas (no nível 100 ou 0). |
| Keyfollow de pitch | 11 = 1:1; 3 = fixo (a nota não muda o pitch). Os de 12 a 16 esticam a afinação. |
| LFO | A medição por zero-crossing não serviu. Vai ser refeita por demodulação de frequência. |

## 5. O que os timbres de fábrica usam

São 128 timbres melódicos e 30 de ritmo. A contagem foi feita localmente, só para priorizar o trabalho.

| Recurso | Parciais melódicos (de 314) |
|---|---|
| Keyfollow de pitch diferente de 1:1 | 290 |
| Bias de nível (TVA) | 216 |
| Envelope de filtro | 183 |
| LFO de pitch | 179 |
| Keyfollow de tempo do envelope | 177 |
| Bias de filtro | 173 |
| Envelope de pitch | 167 |
| Velocity no tempo | 155 |
| Ressonância | 114 |
| Largura de pulso diferente de 0 | 113 |
| PCM | 130 parciais, em 84 dos 128 timbres |

Os pares de parciais combinam assim: 261 somam, 26 fazem ring mais soma e 29 viram par estéreo.

**PCM:** são usadas 68 ondas diferentes, quase todas ataques curtos (bumbo, slap, trompete, guitarra, violino, chimbal) ou loops curtos. O II substitui cada número de onda PCM por um som gerado no mesmo papel:

| Tipo de onda PCM | Substituto gerado |
|---|---|
| Ataque de instrumento | os ataques que o v1 já tem: hammer, breath, pluck, mallet, pop e click |
| Peça de bateria | as 47 peças geradas do kit GM do v1 |
| Loop | ruído filtrado ou ciclo sintético com laço |

A tabela de substitutos é um arquivo nosso. Cada entrada é medida contra a régua: duração, envelope, centroide espectral e afinação.

## 6. Arquitetura do II

- **`v2/src/` em TypeScript primeiro**, para iterar rápido com render offline e testes. O porte para C++ (plugin) e para a web vem depois que o som estiver aprovado.
- **Parcial:**
  - WG: quadrada ou serra, com largura de pulso e sensibilidade a velocity, ou o substituto de uma PCM;
  - TVP: envelope de pitch, keyfollow e LFO;
  - TVF: corte com a inclinação medida, ressonância, envelope, keyfollow e bias;
  - TVA: nível, velocity, dois bias, envelope de 5 tempos e 4 níveis, keyfollow de tempo e velocity no tempo.
- **Pares:** as 13 estruturas, com ring e par estéreo.
- **Partes:** 8 melódicas e o ritmo, nos canais 2-10 como no MT-32, com 32 parciais no total e reserva por parte.
- **SysEx:** a memória da tabela do §3, com checksum. Tem pedido de dado (RQ1) para quem quiser ler de volta.
- **Banco próprio:** 128 timbres e um kit, **desenhados por nós** já no formato de 246 bytes. A partir deles, o programa N de um jogo MT-32 que não manda timbres soa no mesmo papel.
- **Reverb:** nosso, com os quatro modos (sala, salão, placa, eco), tempo e nível vindos do bloco de sistema.

## 7. Fases

| Fase | Entrega | Como medir |
|---|---|---|
| F1 | Parcial completo (WG, TVA, TVF, TVP, LFO, keyfollows, bias, velocity) e render offline | Cada linha do §4 reproduzida, com testes de curva |
| F2 | Estruturas, pares, ring, partes, polifonia e memória SysEx | SysEx de teste: o timbre de jogo carrega e toca; checksum e regiões têm testes |
| F3 | Substitutos de PCM (tabela nossa, por número) | Duração, envelope e centroide perto da régua |
| F4 | Banco próprio: 128 timbres e kit no formato MT-32 | Comparação programa a programa: envelope, brilho e nível |
| F5 | Reverb de 4 modos e estágio de saída | Tempo de cauda e nível por modo |
| F6 | Página de teste, C++ e plugin como modo "II", ao lado do v1 | Paridade TS e C++, como no v1 |

## 8. Riscos

- **Licença:** sem código do Munt. A régua roda só nesta máquina e nada dela entra no branch, a não ser números.
- **Timbres de fábrica:** nunca são convertidos para o banco. O banco é desenho nosso. Os jogos que mandam SysEx próprio soam como o compositor escreveu, menos as ondas PCM, que viram substitutos.
- **PCM:** é onde a fidelidade mais cai. A F3 mede e prioriza as ondas mais usadas.

## 9. Validação (spike, 14/12/2026)

A voz mínima (`src/voice.ts` e `src/pcm.ts`) foi comparada com a régua local nos timbres de fábrica, usados só como entrada de teste: o mesmo timbre vai por SysEx para a régua e pelo nosso parser. Cada timbre foi tocado em C3, C4 e C5. Os números medem três coisas:
- o envelope enquanto a nota está presa (diferença média em dB);
- o tempo de release;
- o brilho, como centroide espectral (nosso sobre o da régua).

O que a medição corrigiu no modelo:
- **O tempo de um segmento quase não depende do tamanho do salto.** No tempo 50, cair 10 unidades leva 0,19 s e cair 100 leva 0,28 s. Subida e descida usam a mesma tabela; o release tem uma escala própria, cerca de 0,43× mais curta.
- **Os níveis do envelope são lineares em dB:** cerca de 0,36 dB por unidade, e 0 é silêncio. O parâmetro de nível (`lv`) tem uma curva própria (§4).
- **O corte do TVF não é um filtro comum.** Os harmônicos são planos até o corte e depois caem num penhasco. Um filtro de 2 polos deixou tudo escuro. O oscilador aditivo, com o corte embutido nas amplitudes dos harmônicos, acerta o h1-h4 em cerca de 3 dB.
- **Estruturas:** o bit 1 marca o primeiro parcial como PCM, e o bit 0 marca o segundo. Com isso, 84 dos 128 timbres usam PCM.

| Conjunto | Envelope com a nota presa | Brilho |
|---|---|---|
| 44 timbres só sintéticos | mediana 3 dB; 28 de 44 com até 4 dB | antes da calibração: mediana 0,69 (escuro) |
| 12 timbres sintéticos, depois da calibração (+15 unidades no corte e serra 1/k^1,1) | mediana 1,6 dB | mediana 1,01; erro médio de 0,40 oitava |
| 16 timbres com PCM, com os substitutos de 18 ondas | 0,7 a 4,2 dB (antes ia até 18 dB) | de 0,4 a 3×: ainda falta calibrar onda por onda |

O release bate em quase todos (ex.: 0,74 contra 0,76 s, 0,16 contra 0,16 s).

**Conclusão provisória:** o modelo próprio a partir de medições chega perto em envelope, release, nível e afinação. Falta:
- calibrar o brilho por onda PCM;
- tratar alguns timbres fora da curva (ElecPiano4, Syn Bass 4, Bird Tweet, Celesta 2);
- medir o LFO de novo, com outro método;
- fazer o teste de ouvido (pares A/B gerados só localmente).

### 9.1 Rodada 2: calibração pelas notas de ouvido (14/12/2026)

Nas 79 comparações da página A/B, a rodada 1 teve 4 "igual", 46 "perto" e 29 "longe". Cada "longe" foi investigado com sondas diretas na régua. Todas são números, sem áudio: `tools/measure/pw-probe*.mjs`, `ring-probe.mjs`, `cofollow*.mjs`, `tvf-shape.mjs`, `tvf-square.mjs` e `pcm-survey.mjs`. O que mudou no modelo:

- **Largura de pulso:** a largura (0–255) é PW·2,55 + (velocidade − 64)·(PWVS − 7). PWVS 7 é neutro, e PWVS 0 com velocidade alta força uma onda quadrada.
  - Até 128 é quadrada. Acima disso, o duty cai ×0,762 a cada 25,5 passos: 0,38 em PW 60 e 0,128 em PW 100.
  - Larguras acima de 128 também escurecem a serra, que chega a 1/k².
- **Ring (estruturas 1, 3, 4, 6 e 9–12):** a soma é a + K·a·b, e o segundo parcial não aparece sozinho. As bandas laterais ficam 14 dB abaixo do primeiro parcial no ring com mix e 10 dB no ring sozinho. Isso dá K = 0,63 e 1,0 na nossa escala. Antes era 4: ring forte demais, e quase todo piano elétrico usa a estrutura 1.
- **Cutoff e afinação grossa:** contado em harmônicos, o cutoff depende só da tecla e do keyfollow do TVF. Um parcial transposto pelo coarse mantém o brilho; antes ele escurecia.
- **Curva do TVF**, medida com serra e quadrada (`tvf-shape.json`):
  - O filtro cai cerca de 20 dB por oitava, e o cutoff sobe cerca de 1/17 de oitava por unidade. Tabelas: `CUT_SAW` e `CUT_SQUARE`.
  - Em 100, o cutoff fica no harmônico 5,4 para a serra; a quadrada vai cerca de 1,2 oitava mais alto.
  - Abaixo de cerca de 55 unidades, sobra só uma senoide, que perde 0,76 dB por unidade.
  - Isso substituiu o deslocamento de +15 e a serra 1/k^1,1, que só compensavam o modelo errado.
- **Envelope do TVF:**
  - Profundidade = 72·(ed/100)^1,17 unidades. Antes era 52·(ed/100)^0,6, profunda demais em valores baixos.
  - A sensibilidade à velocidade multiplica a profundidade por 1 + 0,93·(evs/100)·(vel − 64)/64. Antes ela estava invertida.
- **Ressonância:** é leve, cerca de +7 dB em 30. Antes chegava a 18 dB.
- **Release do TVA:** cai a uma velocidade fixa. O tempo da tabela é para uma queda de 100 unidades, então uma nota sustentada em 60 solta em 60% do tempo. Antes ela demorava 1,5 a 2× mais.
- **PCM:**
  - **O TVF não age sobre parciais PCM:** brilho e nível ficam iguais do cutoff 100 ao 40.
  - Os substitutos à mão foram trocados por um gerador guiado pelo levantamento das 128 ondas (`pcm-survey.json` e `PCM_SURVEY`): nível, envelope em 6 pontos, loop, brilho em 4 instantes e periodicidade.
  - O tom é uma série harmônica cuja inclinação acerta o centroide medido. O ruído é filtrado e calibrado pelo centroide.
  - O brilho acompanha a nota, porque a onda é reamostrada.
  - Erro conhecido: o levantamento marcou o pico de ondas em loop no fim (1,9 s). O gerador usa os pontos medidos e põe o pico no lugar dele.

| 79 timbres, 233 medições de brilho | Rodada 1 | Rodada 2 |
|---|---|---|
| Dentro de 0,75–1,33 | 114 | 156 |
| Erro médio | 0,52 oitava | 0,40 oitava |
| Envelope com a nota presa (mediana) | 2,4 dB | 2,3 dB |
| PCM dentro da faixa | 48 de 104 | 67 de 104 |

Ainda fora:
- **Xylophone:** o envelope da onda 33 está 9 dB longe.
- **Orche Hit**, **Ice Rain** e **Marimba:** misturam PCM e parciais sintéticos em estruturas estéreo.
- **ElecPiano4:** o envelope está 16 dB longe.
- **Bird Tweet:** sai mudo aos 0,3 s.
- **Harpsi 2 e 3:** estão escuros, e o release delas está curto.

### 9.2 Rodada 3: notas trocadas e ataques (14/12/2026)

Na rodada 2, as notas de ouvido foram 26 "igual", 42 "perto" e 11 "longe". O retorno foi que alguns timbres soavam idênticos, mas numa nota musical errada, e que os ataques de cordas e pianos estavam fora. As sondas novas medem só números: `saw-width*.mjs`, `pcm-pitch.mjs` e `pcm-attack.mjs`, além de scripts de comparação locais.

- **A serra cai uma oitava com pulso largo.** Com largura acima de 128 (PW acima de 50, com PWVS neutro), aparecem componentes nos múltiplos ímpares de f/2.
  - Em PW 55 eles ficam em −11 dB, em PW 60 em −4 dB, e de PW 65 em diante o f/2 é tão forte quanto o fundamental.
  - Até 523 Hz o efeito não depende da altura. Pela tecla, ele cai para cerca de −10 dB a partir da tecla 78 e some a partir da 84.
  - Os timbres de fábrica usam muito serra com coarse +12 e PW largo, por isso 14 timbres soavam uma oitava acima.
  - O oscilador agora roda numa grade de f/2. Os índices pares são os harmônicos normais; os ímpares soam só quando há essa queda de oitava.
- **PCM gravado em outra oitava:** a onda 49 (órgão) soa uma oitava abaixo da nota, a 50 uma acima, e as 17, 71 e 90 três oitavas acima. A tabela é `PCM_OCTAVE`, só para ondas tonais com oitava limpa.
- **Bias do TVF:** o sinal estava invertido. Níveis abaixo de 7 escurecem longe do ponto, a cerca de 60 unidades por oitava no nível 0, ou seja 0,7 × a tabela. A atenuação abaixo do cutoff tem piso perto de −42 dB.
- **Harmônicos até Nyquist:** o LA32 mantém harmônicos fortes quase até 16 kHz (num quadrado de 2960 Hz, o h5 a 14,8 kHz fica em −22 dB). Os de cima dobram de volta suavemente, entre −35 e −49 dB.
  - Nós cortávamos tudo acima de 14,4 kHz, e isso apagava o brilho dos parciais agudos que os pianos elétricos usam como moduladores de ring.
  - Agora há uma queda medida perto de Nyquist (`topRolloff`), e a dobra sai da própria recorrência.
- **Ring:** opera sobre os sinais já filtrados, nos dois lados. O coeficiente foi recalibrado depois do modelo novo do filtro: K = 1,12 no ring com mix e 1,78 no ring sozinho.
- **Ataque do TVA:** qualquer tempo acima de 0 leva pelo menos 4,5 ms; só 0 é instantâneo. Pontos medidos: 1 → 4,5 ms, 5 → 6 ms, 8 → 8 ms, 10 → 9,5 ms. Antes chegava a 0,5 ms, um clique.
- **Ataque das ondas PCM:** os primeiros 50 ms de cada onda, em janelas de 5 ms (`PCM_ATTACK`): o arco do violino, o martelo do piano, o sopro do trompete. O levantamento anterior só tinha pontos a partir de 50 ms.

| 79 timbres, 233 medições de brilho | Rodada 1 | Rodada 2 | Rodada 3 |
|---|---|---|---|
| Dentro de 0,75–1,33 | 114 | 156 | 186 |
| Erro médio | 0,52 oitava | 0,40 oitava | 0,30 oitava |
| Envelope com a nota presa (mediana) | 2,4 dB | 2,3 dB | 2,1 dB |
| Timbres com a nota errada | 16 | 16 | 3 |

Os 3 que ainda saem na nota errada são Timpani em C5 (o PCM encobre o parcial quadrado), Bird Tweet (muito agudo) e Orche Hit. O Engl Horn aparece na medida por correlação, mas o fundamental está certo.

Ainda fora:
- **Cordas:** sobem de 2 a 5 dB cedo demais entre 15 e 20 ms, e o patamar do arco do violino é mais curto que na régua.
- **Honkytonk, ElecPiano1 e Harp 1:** ainda falta brilho no ataque; o modulador agudo de 3,3 kHz está mais escuro que na régua.

### 9.3 Rodada 4: ondas PCM no tempo da onda (14/12/2026)

Notas de ouvido da rodada 3: 44 "igual", 33 "perto" e 2 "longe" (Guitar 1 e Xylophone). A causa medida: **a onda PCM é reamostrada**, então em C5 ela toca duas vezes mais rápido, e o envelope dela também anda duas vezes mais rápido. Em C3 é o contrário. O gerador agora conta o tempo da onda (`wt`) em vez do tempo do relógio.

Com isso, o envelope do Xylophone foi de 9,3 dB de diferença para 0,5 dB. No total, 192 das 233 medições de brilho ficaram dentro da faixa, com erro médio de 0,28 oitava.

A página agora marca o quanto o lado B de cada timbre mudou desde a rodada anterior (`change`, em dB) e abre filtrada em "Mudou". Assim, a escuta fica só no que foi alterado.

Ainda fora: depois de soltar a nota, a régua deixa uma cauda baixa, de −30 a −50 dB, que no nosso some.

### 9.4 Rodada 5: forma do espectro das ondas PCM (14/12/2026)

Retorno de ouvido: o Tube Bell estava "quase igual, mas com uma abelha de fundo". A medida mostrou que as ondas 34 e 50 têm espectro de formante: um pico em 375–750 Hz, um vale em 1,5–3 kHz e um segundo pico em 3–6 kHz. O gerador usava uma queda única ajustada ao centroide, e isso punha energia demais entre 1 e 4 kHz, de −9 a −13 dB contra −26 a −38 dB na régua. Era esse o zumbido.

Agora `pcm-bands.mjs` mede a energia de cada onda em 7 faixas de oitava, em 0,02, 0,1 e 0,4 s (`PCM_BANDS`, só números). O gerador lê o nível de cada harmônico nessa curva, interpolando no tempo e em log-frequência.

O Tube Bell (ondas PCM sozinhas, 2–8 kHz) foi de −9/−13 dB para −28/−25 dB, com a régua em −38/−24 dB. No total, 198 das 233 medições de brilho ficaram dentro da faixa, com erro médio de 0,25 oitava.

### 9.5 Rodada 6: caimento, cauda e a "abelha" (14/12/2026)

Retorno de ouvido: sobrava diferença só no caimento da onda (com um degrau no gráfico do Tube Bell). Vários timbres estavam "iguais, mas com uma abelha de fundo", e por isso ficaram em "perto".

**TVA em dB** (`tva-floor.mjs`, `tva-keyfollow.mjs`):
- **Queda até o nível 0:** os níveis valem 0,36 dB por unidade, mas uma queda até o nível 0 mira cerca de −80 dB no mesmo tempo. Por isso o T80 cai 21 dB/s, e não 9.
- **Release:** cai 36 dB por tempo de release e segue até o fundo.
- **Cauda:** quando uma queda já está 38 dB abaixo de onde começou, ela não passa de 16 dB/s. É a cauda fraca que a régua deixa depois de soltar a nota; o nosso cortava em silêncio.
- **Keyfollow de tempo:** acelera as notas agudas em 2^(oitava·e), com e = 0,077, 0,18, 0,36 e 0,72 para os valores 1 a 4. Nós usávamos 0,5 a 2, de 3 a 6 vezes demais. O AcouPiano1 em C5 morria três vezes mais rápido que na régua.
- **Velocidade no tempo:** só encurta o ataque, por 2^(−(vel−64)/64·v), com v = 0,39·2,27^(sens−2). Não muda as quedas.

**Degrau do filtro:** quando o envelope do TVF levava o cutoff abaixo de 55, o filtro trocava de ramo de uma vez: sumiam os harmônicos e 1,5 dB do fundamental. Era o degrau de cerca de 3 dB no Tube Bell em C4, por volta de 0,45 s. Agora a passagem é contínua.

**A abelha:** era a energia entre os harmônicos da nota.
- **Ondas com parciais fora da série harmônica:** `pcm-peaks.mjs` mede os 24 picos mais fortes de cada onda (razão de frequência e nível, em 3 tempos). O substituto toca exatamente esses parciais, mas só nas ondas tonais (periodicidade ≥ 0,75); nas de ruído os picos são acaso.
  - Antes, o Glasses tinha uma escada em 1598, 2129 e 2662 Hz no lugar de 1248 e 2275 Hz.
  - No Elec Org 1, o 652 Hz estava 25 dB alto.
- **Ruído das ondas PCM:** agora passa por um filtro de banda por oitava medida, normalizado pela própria potência. O sopro do Flute 1 está em 0,9–1,5 kHz, como na régua; antes ficava em 160–500 Hz.
- **Atualização em degraus:** o nível e os harmônicos mudavam a cada 16 ou 32 amostras. Agora andam em rampa, amostra por amostra.

O ruído das ondas PCM passa por dois filtros de banda em série por oitava (Q 1,41), com bordas íngremes em volta das faixas que têm energia. A onda 53, o sopro, fica a −61 dB abaixo de 375 Hz na régua.

| 79 timbres | Rodada 5 | Rodada 6 |
|---|---|---|
| Brilho dentro de 0,75–1,33 | 198 de 233 | 197 de 234 |
| Erro médio de brilho | 0,25 oitava | 0,27 oitava |
| Envelope com a nota presa (mediana) | 2,1 dB | 1,2 dB |
| Envelope com a nota presa (média) | 2,65 dB | 1,60 dB |

### 9.6 Rodada 7: comentários de ouvido, sem mexer no que está igual (14/12/2026)

Na rodada 6, 69 timbres ficaram em "igual" e estão congelados (`local/frozen.json`). Os pendentes vieram com comentários escritos.

**Regra nova:** toda mudança no modelo passa por `frozencheck`. Ele compara o modelo novo com o da rodada 6 nos 69 timbres congelados, pelo nível e pelo brilho a cada 20 ms em C3, C4 e C5. Se algum mexer mais que 1 dB ou 0,05 oitava, a mudança volta, mesmo que a medida diga que ela está certa. A diferença amostra por amostra do comparador exagera: qualquer mudança de fase conta.

**Medidas novas** (só números):
- **Envelope de altura** (`pitch-env.mjs`): profundidade de 50·2^(d−10) semitons para uma excursão de 50 unidades; os tempos batem com a tabela que já usamos.
- **Velocidade no envelope de altura** (`pe-velo-neg.mjs`): tira 0,24, 0,49 ou 0,99 da profundidade em velocidade 0, de forma simétrica.
- **LFO** (`lfo.mjs`): o ritmo bate; a profundidade é 0,0049·d semitons.
- **Oitava abaixo da serra** (`saw-sub-cutoff.mjs`): some com o cutoff. Fica +2,4 dB no cutoff 70, −0,5 no 60, −4,5 no 56, −7,7 no 54, e some de 50 para baixo. Não depende da altura (`saw-sub-pitch.mjs`).
- **TVA** (`tva-short.mjs`, `tva-seg.mjs`): o nível 0 fica em −36 dB, e a queda continua no mesmo passo até cerca de −44 dB, depois cai devagar. Um último segmento que cai até 0 usa a tabela de release; os outros segmentos, e as quedas que não vão até 0, usam a tabela normal.
- **Ondas longas** (`pcm-loopenv.mjs`): 17 ondas ainda soam aos 2 s. A maioria é um ciclo rítmico que se repete a cada 0,32–1,83 s, e esse padrão acelera com a altura. É o "pipipi" do Ice Rain (a onda 105 tocada 31 semitons acima).

**O que entrou**, sem mover nenhum congelado:
- ondas longas em ciclo, com o padrão medido a cada 10 ms (Ice Rain);
- ondas de tambor quase tonais (periodicidade de 0,7 a 0,75) usando os picos medidos (a onda 46 do Timpani tem parciais em 1,0× e 1,5×);
- a oitava abaixo da serra sumindo com cutoff fixo de 52 para baixo (Bird Tweet).

**O que não entrou, porque mexia em timbres julgados iguais:**
- o TVA novo (moveu 27);
- a velocidade no envelope de altura (moveu 13: melhora o Bird Tweet, piora o Syn Brass3);
- o LFO 0,0049 (moveu 9);
- a oitava da serra sumindo com o envelope do filtro (aproxima Syn Bass 4 e Harmo Pan da régua, mas os move).

Esses quatro ficam atrás de chaves em `TUNE`, com o comportamento da rodada 6 como padrão. Nos quatro, a medida não explica sozinha o que o ouvido aprovou, e isso ainda precisa de estudo.

### 9.7 Rodada 8 (14/12/2026)

Na rodada 7, mais 4 timbres ficaram em "igual" (Bird Tweet, Timpani, Glasses, Ice Rain): agora são 73 congelados. Os 6 pendentes vieram com comentários. Toda mudança passou de novo pelo `frozencheck`, com 0 de 73 movidos.

| Timbre | Comentário | O que mudou |
|---|---|---|
| Funny Vox | B suavizado demais | A ressonância da régua cresce muito acima de 20 (`tvf-res.mjs`: +25 dB no pico em 20, +39 dB em 30, com cutoff 70). Ganho extra de (re−20) dB, só no pulso mais estreito (PW 98 ou mais). Aplicado a todos, moveria 10 congelados. Brilho em C4: 830 na régua, 842 no nosso (era 588). |
| Xylophone | B menos estridente | Nos primeiros 0,1 s, os picos da onda 33 se inclinam até o brilho medido aos 10 ms. Só nessa onda: no Timpani, no Pizzicato e na Sitar a mesma inclinação mexia em timbres aprovados. |
| Orche Hit | menos brass no B | Por partial: a serra e os outros hits soavam 2 a 4 dB acima da régua, em relação à onda 47 (as cordas). A onda 47 subiu 3 dB; nenhum timbre congelado a usa. |
| Recorder, Koto | B um pouco abafado | A régua fica mais clara por causa da ressonância e do bias acima de 7, com cutoff baixo. Testei duas regras mais estreitas: uma não teve efeito, a outra moveu o Oboe, o Chorale e o Syn Mallet. Não entrou. |
| Harmonica | mais violino, menos brass | O partial de pulso estreito (PW 95, cutoff 72, ressonância 26) fica mais claro que a régua. Na régua, a largura de pulso quase não muda o brilho. Mexer nisso move os congelados de pulso. Ficou para estudar. |

### 9.8 Rodada 9 (14/12/2026)

Na rodada 8, mais 5 timbres ficaram em "igual" (Funny Vox, Harmonica, Recorder, Xylophone, Koto), somando 78 congelados. Só o Orche Hit ficou pendente, com o comentário "parece notas divergentes".

O hit de cordas usa a onda 47, que é pouco periódica (0,44). Por isso nós a tocávamos como ruído em bandas. A régua, porém, tem parciais fixos de 0,26×, 0,51× e 0,70× (70, 134 e 182 Hz em C4), e o ouvido os escuta como notas. A onda 47 agora toca esses picos medidos, que já estavam em `pcm-peaks.json`.

As partials PCM cujo último segmento cai a 0 também passam a usar o TVA medido: nível 0 a −36 dB e o último segmento cronometrado pela tabela de release. No Orche Hit, a cauda vai de −76 para −57 dB aos 0,4 s (a régua fica em −31).

`frozencheck` com base na rodada 8: 0 de 78 movidos, com o pior caso em 0,28 dB.

### 9.9 Rodada 10 (14/12/2026)

Orche Hit, comentário: "tem uma buzina de carro no fundo".

Por partial: a onda 23 (trompete), tocada uma oitava acima, some na régua por volta de 0,12 s (cerca de 400 dB/s). No nosso ela se arrastava. O levantamento tem só 6 pontos (0,2 s e depois 0,5 s), e entre eles a queda virava uma rampa longa.

`pcm-shortenv.mjs` mede o nível a cada 10 ms em 1,2 s, para as 68 ondas que se apagam sozinhas. Esse envelope vale só para as ondas 23 e 47: aplicado a todas, ele moveu Timpani e Xylophone, que estão congelados. Agora o trompete cai como na régua (−15/−29 dB aos 0,14/0,18 s; a régua dá −18/−34).

A serra grave (PW 100) segue 3,6 dB acima da régua. A causa é o pulso estreito, mas mexer nele move o Funny Vox, que está congelado.

### 9.10 Músicas e nível absoluto (14/12/2026)

Na rodada 10, o Orche Hit também ficou igual: agora são 79 timbres congelados. O próximo passo é comparar músicas inteiras. A página `tools/compare/songs.html` toca o mesmo MIDI na régua (A) e no II (B), e a troca entre A e B é no mesmo ponto da música. A ferramenta local renderiza as 12 músicas de demonstração do repositório (até 60 s), em mono, sem reverb e sem bateria (o II ainda não tem kit). Os programas GM viram o timbre MT-32 mais próximo nos dois lados, e os WAVs ficam em `local/songs/`.

**Nível absoluto.** Na página de timbres, os dois lados tocam no mesmo volume. Na música, o que conta é o volume de cada instrumento em relação aos outros, e isso nunca tinha sido medido. Medi 263 partials isolados (só estruturas de mistura):
- os partials de síntese ficavam 3 dB acima da régua, mais 0,19 dB por unidade de ressonância (até 24); o resíduo é de 1,4 dB;
- os PCM variam por onda (−4 a +6 dB). A mediana por onda vai para `PCM_ABS_DB`, e o resíduo é de 1,3 dB.

A correção vale para o timbre inteiro, como um ganho único igual à média das correções dos seus partials. Assim o equilíbrio interno, que foi aprovado de ouvido, não muda: com o volume igualado, o `frozencheck` mostra 0 de 79 movidos. Entre os 128 timbres, a diferença para a régua caiu de +4,5 ± 2,7 dB para +0,8 ± 1,9 dB. O Harp 1 ainda fica em +6 dB.

**Músicas, rodada 1** (ouvido): 10 de 12 igual. Castle Gate e Amber Road tiveram o comentário "tá até melhor". Mountain King, Lantern Town, Pachelbel e Harbor Dawn ficaram com "o A tem mais brilho"; Greensleeves, com "sopro no ataque da flauta".

O brilho que faltava estava no alto do espectro. Nas ondas PCM tonais tocamos só os 24 picos mais fortes; a régua guarda a energia de banda medida acima deles. No Pizzicato, a faixa de 8 a 16 kHz fica em −65 dB na régua e ficava em −119 no nosso; Marimba e Guitar 1 seguem o mesmo padrão. Agora, nas ondas totalmente tonais, as bandas acima do pico mais alto entram como ruído filtrado com o peso medido (`TUNE_PCM.air`), só quando somam até 2% da energia. No Pizzicato, a faixa de 8 a 16 kHz passa para −65 (régua −65), e a de 4 a 8 kHz, para −62 (régua −54). `frozencheck`: 0 de 79.

Na régua, as músicas agora tocam com 64 partials em vez de 32 (o gerenciador de partials é refeito no harness, sem mudar o protótipo). Assim ela também não corta notas, como o II, que não tem limite no render.

**Ficou para depois:** o ruído da onda 43 no Harpsi 1 (−15 dB fora dos harmônicos na régua, −86 no nosso); o aliasing dos partials de síntese; o sopro no ataque da flauta.

**Músicas, rodada 2** (ouvido): "a fidelidade está muito boa; falta um pouco mais de agudo na nossa". Nas 12 músicas, a média da faixa de 8 a 16 kHz ficava 5,6 dB abaixo da régua; abaixo de 4 kHz a diferença era de cerca de 1 dB. Agora há um shelf de agudos na saída: +7 dB a partir de cerca de 7 kHz (`TUNE.shelfDb`, `shelfHz`). A média de 8 a 16 kHz passou para +0,4 dB, e de 4 a 8 kHz, para +0,7.

Esse estágio vale para todos os timbres, porque foi pedido em cima das músicas. O `frozencheck` mostra 12 dos 79 congelados mais claros no topo; os maiores são Harpsi 1 (0,56 oitava), Harmonica (0,24), Orche Hit (0,19) e Harpsi 2 (0,17). A página de timbres deve ser reouvida para esses quatro.

### 9.11 Kit de bateria

A régua toca a bateria na parte de ritmo (canal MIDI 10): 85 teclas, cada uma com timbre de ritmo, nível e pan. São 30 timbres que usam as ondas PCM 54–73, 82 e 83, e nenhum timbre congelado usa essas ondas. Foram comparadas 34 teclas (35–75), A contra B, com `songs/drums.ts` (local).

- **Ataque:** o bumbo e os tons soavam abafados, 1,5 a 2,9 oitavas mais escuros nos primeiros 20 ms. A inclinação de ataque, que antes só valia para a onda 33, agora vale também para as ondas de bateria, com alvo 0,2 × o da onda 33 (`TUNE_PCM.drumTilt`). O centróide do bumbo no começo passou de 72 para cerca de 216 Hz; na régua é 177 Hz.
- **Sem sustain ignora o note-off:** medido na régua, o chimbal aberto soa igual segurado por 0,05 s ou por 1,5 s. Um timbre sem sustain toca o envelope até o fim (`TUNE.noSusIgnoresOff`). Os 79 congelados não mudaram.
- **Nível por onda:** a tabela `PCM_ABS_DB` ganhou as ondas de bateria, pela mediana das teclas. As ondas 58 e 59 foram acertadas à parte: o chimbal fechado usa só a 58, e o aberto usa a 58 e a 59.

Resultado: 31 das 34 teclas ficam a até 1,2 dB da régua, com distância de envelope de 1 a 5 dB. Três ficaram para depois:
- Maracas: −6,6 dB, com o rabo curto.
- Os dois apitos de samba (SmbaWhis S e L): são partials de síntese, e a nossa nota acaba antes.

**Músicas com bateria:** a régua reserva 7 partials por parte e 8 para o ritmo (64 no total). As 7 músicas com bateria foram renderizadas de novo e ficaram entre −2 e +1,6 dB de diferença de nível.

### 9.12 Pitch bend e músicas de jogos

Medido na régua (`tools/measure/bend.mjs`):
- O bend é `faixa do bender × roda`. Ele chega a ±12, ±2 e ±24 semitons nas faixas 12, 2 e 24.
- A mudança é imediata, sem rampa.
- O bend é o mesmo em qualquer keyfollow de pitch.
- Ele só soa no partial com o bender ligado (`wg.bender`).

`renderNote` agora recebe uma curva de bend em semitons. Os 79 timbres congelados não mudam.

Para as músicas de jogos (locais), o renderizador do II ganhou um modelo da memória do MT-32 alimentado pelo SysEx da música:
- timbres de memória, patches, patch temp, setup de ritmo e canal de cada parte;
- curvas de volume medidas na régua: CC7 e CC11 seguem a mesma curva (−5,3 dB em 100, −12,4 em 71, −24 em 40), e o nível de cada tecla de ritmo tem curva própria;
- o output level do patch temp não muda nada.

**Jogos, rodada 2** (ouvido): Opening, Vohaul e Monolith ficaram "igual"; Keronian Bar ficou "perto". Comentários: "faltou o violino fino no início" e "a percussão está bem *tum*, principalmente a caixa".

- **Violino do início:** ele entra num fade-in de volume (CC7 de 0 a 69 em 4 s). O renderizador lia o volume só no ataque da nota. Agora o volume da parte acompanha o CC7 e o CC11 durante a nota. O `renderNote` está igualado à régua no volume 100, então o ganho entra como `curva(v) / curva(100)`. Antes, as partes saíam 5 a 9 dB baixas.
- **Caixa:** na régua, a Acou SD (onda 55) tem o corpo forte abaixo de 250 Hz. A nossa tinha ruído demais em 250–500 Hz e acima de 4 kHz. A medida de periodicidade dá 0,62 de tom a essa onda, um tom harmônico em 86 Hz que não é o corpo. Com 0,25 a distância por bandas cai de 46 para 19. O chimbal (onda 58) passou de 0 para 0,3, e a distância caiu de 31 para 16. Isso está na tabela `WAVE_TONAL`, e o nível da onda 55 foi reacertado.

**Jogos, rodada 4** (ouvido): "a caixa ainda está longe". Medido na régua, a amostra da caixa (onda 55) acaba de repente perto de 0,13 s: cai 25 dB em 20 ms. A nossa decaía devagar e estava 17 dB acima da régua em 0,14 s. O envelope curto medido (`PCM_SHORTENV`, de 10 em 10 ms) agora vale para todas as ondas de bateria que o têm. Nenhum timbre congelado mudou, e o erro de envelope do kit ficou entre 0,5 e 4 dB na maioria das teclas. O nível da onda 82 (Quijada) foi reacertado.

### 9.13 Bateria, rodada 1 (ouvido) e o golpe

**Notas:** 12 igual (Cabasa, Claves, Cowbell, timbales, agogôs, High Bongo, High e Low Conga, Maracas, Quijada), 9 perto e 9 longe. As ondas das peças "igual" (66, 67, 68, 70–73, 82, 83) ficam congeladas.

**Comentários:**
- Chimbais, pratos e pandeiro: "abelhinha, não um barulho metálico", "um chiado, não um prato".
- Bumbo e caixa eletrônica: "frouxo, sem ataque nem grave", "sem grave, sem pancada".
- Tons: "falta ataque".

O que estava errado:
- **A abelha:** em ondas de ruído, o tom substituto era uma série harmônica na altura da tecla. Ela modulava o ruído a 266 Hz, uma linha 17,5 dB acima da mediana no ride; a régua não tem essa linha. Agora o tom das ondas de bateria são os picos medidos da própria onda (`PCM_PEAKS`), na proporção ajustada por bandas onda a onda (`WAVE_TONAL`).
- **O golpe:** `pcm-bands` começa em 20 ms, com uma janela de 128 ms, e não via a baqueta. Acima de 1 kHz, nos primeiros ms, o nosso tom ficava 40 a 60 dB abaixo da régua. `tools/measure/pcm-attack.mjs` mede as bandas de 0 a 8 ms e de 8 a 16 ms (`DRUM_HIT`). Nos primeiros 20 ms o ruído usa essas bandas, e o tom entra em 8 ms (`TUNE_PCM.hitRamp`).

Os níveis das ondas 57, 64, 65 e 69 foram reacertados. Os timbres congelados não mudaram.

**Bateria, rodada 2** (ouvido): Rim Shot, SmbaWhis S e Tambourine passaram a "igual"; Clsd HiHat, Ride e Mt HiConga subiram de longe para perto. Comentários: "tom errado" nos tons e na conga; "nada metálico" nos chimbais abertos e no crash; no ride, "apareceu o metal, mas está fraco".

- **Conga 6 semitons abaixo:** num timbre sem sustain, o nosso envelope de altura soltava para zero no fim, o que dava −profundidade semitons. A régua segura o último nível. Isso agora vale nas ondas de bateria ainda abertas (`TUNE.peHold`); as peças "igual" não mudam. A conga foi de 523 para 758 Hz (régua 738).
- **Tons:** a própria amostra cai de altura; mesmo com o envelope de altura desligado, a régua vai de 102 a 89 Hz. `tools/measure/pcm-drift.mjs` mede essa queda na onda 57: +2,3 semitons no golpe, −0,4 em 0,35 s (`DRUM_DRIFT`). As outras ondas são ruidosas demais para medir assim.
- **Metal:** as ondas 59, 60 e 61 (chimbal aberto e crash) recebem 0,35 de picos medidos.
- **Bumbo:** metade do corpo já soa no golpe (`HIT_BODY`).
- **Níveis:** as ondas 54, 59, 60 e 61 foram reacertadas.

### 9.14 Bateria: modelo modal

**Bateria, rodada 3** (ouvido): Mt HiConga "igual"; bumbo, caixa eletrônica, crash, ride, os dois chimbais abertos e o Low Bongo "longe". Com 24 picos fixos sobre ruído moldado, cada rodada consertava um lado e abria outro.

**O modelo novo**, só nas ondas ainda abertas (54, 56, 58–62):
- `tools/measure/pcm-modes.mjs` mede as linhas espectrais mais fortes de cada onda em C4: razão de frequência, nível e queda em dB/s. São 96 linhas na caixa eletrônica, 14 no bumbo, 160 no chimbal e no ride, 320 nos loops (59, 61) e no crash (60).
- Cada linha é um oscilador com fase espalhada e queda própria (`DRUM_MODES`). O envelope medido da onda continua mandando no nível total.
- O ruído da baqueta fica por cima do corpo e some em 20 ms, sem cross-fade (`HIT_NOISE`). No bumbo ele só usa as bandas acima de 375 Hz, porque o corpo são os modos.

**Medidas** (correlação do espectro fino com a régua, detalhe de 30 Hz, 300 Hz a 14 kHz):

| Peça | Antes | Modal |
|---|---|---|
| Ride | 0,23 | 0,77 |
| Chimbal fechado | 0,13 | 0,70 |
| Chimbal aberto 1 | 0,51 | 0,81 |
| Crash | 0,50 | 0,79 |

- O clique do bumbo (energia de alta frequência nos primeiros 12 ms) ficou em 0,0120, contra 0,0111 da régua; antes era 0,0025.
- As outras 23 peças saem idênticas byte a byte, e os 79 timbres congelados não mudaram.
- Os níveis das ondas 54, 56 e 58–62 foram reacertados.

**Aberto:** depois de 24 ms o bumbo ainda tem menos alta frequência que a régua. O Low Bongo divide a onda 67 com o High Bongo, que está "igual", e não foi mexido.

**Bateria, rodada 4** (ouvido): Clsd HiHat, OpenHiHat2, Ride e Hand Clap passaram a "igual"; bumbo, caixas, tons, crash e OpenHiHat1 "perto"; Low Bongo "longe". Comentários e o que cada um era:

- **Tons, "ruído de gatinho no fim":** o ruído do tom era quase todo da banda abaixo de 375 Hz e tremia em volta da nota (linhas a −11 dB em 55 e 66 Hz; a régua não tem nada acima de −28 dB). A onda 57 passou ao modelo modal, e o ruído de uma onda modal não usa mais a banda grave: o corpo são os modos. A altura do tom agora segue a régua dentro de 2 Hz de 10 ms a 0,6 s.
- **Caixa eletrônica, "tom diferente e um metálico":** o corpo da régua é uma linha só, que desce de 253 para 157 Hz em 80 ms. Os modos fixos borravam essa descida em várias alturas falsas, e as 96 linhas até 14 kHz soavam como metal. Agora o corpo é uma linha que desliza (`SLIDE_BODY`, `DRUM_DRIFT`) e o resto é ruído.
- **Bumbo, "ataque mais aberto, mais cauda":** a régua tem um ronco de 55 a 180 Hz que continua depois do golpe; o nosso só tinha uma linha em 20 Hz. `pcm-modes.mjs` agora mede as linhas da cauda (0,2 a 0,5 s). O ruído da baqueta dura mais (`HIT_TAU`) e mantém o formato de bandas do golpe até 60 ms.
- **Caixa, "A é mais estridente":** os filtros de banda começavam vazios e levavam uns 10 ms para encher, o que comia 10 dB do golpe. Nas ondas 54 a 57 eles já começam cheios (`WARM_WAVES`). A oitava de cima tinha 10 a 15 dB a mais por vazamento dos filtros (`BAND_TRIM`).
- **Low Bongo:** o tom substituto punha um 262 Hz falso embaixo das linhas reais de 508 e 309 Hz. A onda 67 é dividida com o High Bongo, aprovado de ouvido, então os picos medidos entram só na altura do Low Bongo (`PEAKS_AT_COARSE`).

Só essas 7 peças mudaram; as outras 23 saem idênticas byte a byte e os 79 timbres congelados não mudaram.

### 9.15 Apitos de samba (rodada 5 da bateria)

**Bateria, rodada 5** (ouvido): bumbo e Acou HiTom "igual"; as outras 8 peças abertas "perto", sem comentários. Medindo os apitos (parciais de síntese, não PCM):

- **Altura 6 semitons abaixo** (1.400 Hz contra 1.950 Hz): o mesmo defeito da conga. Sem sustain, o envelope de altura soltava para zero; agora segura o último nível também nos parciais de síntese (`TUNE.peHold`).
- **Duração curta** (0,22 s contra 0,36 s no longo; 0,07 contra 0,12 no curto): um passo do TVA que mantém o nível é uma espera do tempo inteiro, não 0,65 dele. T 52 segura 0,33 s e T 37, 0,09 s. Vale só em parciais de síntese de timbres sem sustain (`TUNE.holdFull`).
- **Sem harmônicos e 6 dB abaixo:** o corte do filtro, em harmônicos, anda com a tecla contra o keyfollow da altura, não contra 1. Com a altura fixa (keyfollow 0), a régua soa igual em qualquer tecla; o nosso descia o corte uma oitava na tecla 72 e sobrava só uma senoide (`TUNE.kfPitch`).

Depois: duração 0,35 s contra 0,36 s e 0,12 s nos dois; 3º harmônico −13 dB contra −15 dB; nível dentro de 1,2 dB. O apito curto estava "igual" e mudou junto, porque o defeito era o mesmo; precisa ser reouvido. As outras 28 peças saem idênticas e os 79 timbres congelados não mudaram.

### 9.16 Auditoria por medida e os timbres melódicos de bateria

**Auditoria** (`scratchpad/sysex/audit.ts`, local): os 128 timbres em C3, C4 e C5 e as 30 peças, nosso som contra a régua, em nível, duração, envelope, bandas e espectro fino. Os 16 mais suspeitos foram a uma página A/B (`index.html?set=audit`).

**Resultado de ouvido:** dos 10 timbres já aprovados que a medida contestava, 9 continuaram "igual" (Timpani, Sho, Whistle 2, Celesta 2, Harp 1, Sitar, Ice Rain, Marimba, Tube Bell); só o Bird Tweet caiu para "perto" ("a frequência está diferente"). Wind Bell foi aprovado. Conclusão: diferenças de 5 a 8 dB de nível ou de 0,2 a 0,6 s de duração nessas medidas não são ouvidas como diferença de timbre; a auditoria serve para achar extremos, não para reprovar.

**Timbres melódicos de bateria** (Deep Snare, Cymbal, MelodicTom, Taiko, Elec Perc1 e 2): as ondas 0 a 11 são as mesmas amostras das ondas 54 a 65 da bateria (mesmo endereço e tamanho na tabela; só muda a marca de altura). Elas agora recebem o modelo de bateria (`drumAlias`). Espectro fino contra a régua: MelodicTom 0,38 → 0,84; Deep Snare 0,30 → 0,61; Cymbal 0,21 → 0,68; Taiko 0,77 → 0,86. O Cymbal ficou 2 a 5,6 dB abaixo da régua; não foi reacertado.

**Bird Tweet:** em velocidade 127 a altura já bate com a régua; em 100 a régua começa 5 semitons abaixo e em 60, 12,5 abaixo. É a velocidade no envelope de altura, medida em §7 e desligada (`peVeloOn: 0`). Ligada, ela move 15 timbres aprovados, então a decisão é de ouvido: página `index.html?set=pevelo`.

**Bateria, rodada 6** (ouvido): Crash e SmbaWhis L "igual". Tons grave e médio, "chiado no ataque": o ruído da baqueta sobrava 7 a 12 dB acima de 4 kHz entre 12 e 40 ms; ele vale 0,6 nessas duas alturas (`HIT_COARSE`), e o tom agudo, aprovado, não muda. Caixa eletrônica, "chiado no fim": o ruído residual sobrava 10 a 15 dB depois de 0,4 s; a parte do corpo subiu de 0,72 para 0,85.

**Fechamento de ouvido (2026-12-14):** as três páginas voltaram com tudo "igual", sem comentários.

- **Velocidade no envelope de altura ligada** (`peVeloOn: 1`): Bird Tweet e os 14 timbres aprovados que mudam com ela (Syn Brass3, Ice Rain, Sitar, Str Sect 2, Fantasy, Harmonica, Brs Sect 1, Sho, Str Sect 3, Syn Bass 3, Engl Horn, Sax 1, Syn Brass2, Timpani) foram reouvidos com a regra ligada e ficaram "igual".
- **Timbres melódicos de bateria:** Cymbal, Deep Snare, Elec Perc1, Elec Perc2, MelodicTom e Taiko "igual" com o modelo de bateria. São 86 timbres aprovados.
- **Bateria, rodada 7:** Acou SD, Elec SD, tons grave e médio, OpenHiHat1 e Low Bongo "igual". As 30 peças da bateria estão aprovadas.

A conferência de aprovados passa a comparar contra o código deste ponto: fora os 21 timbres acima, nenhum dos 86 mudou.

### 9.17 Os 42 timbres restantes (15/12/2026)

**Rodada 1 de ouvido** (`index.html?set=rest`): 31 "igual", 10 "perto", 1 "longe". Com isso são 117 de 128 timbres aprovados.

- **Sopro no ataque** (Flute 2, Piccolo 2, Panpipes, BreathPipe: "falta a sensação de sopro", "falta o vento no ataque"): as ondas 26, 27 e 48 têm na régua um chiado de ar de 20 a 40 dB acima de 3 kHz nos primeiros 50 ms, e o de 26 fica na sustentação. O modelo de picos tratava essas ondas como tom puro. Agora há uma camada de ruído por faixa (`BREATH`, `BREATH_T`), medida como o que a régua tem além do nosso em cada faixa, onda sozinha em C4 (`tools/measure/pcm-breath.ts`, quatro passadas). Os filtros são dois passa-faixa de Q 1,41 em série: com um só, de Q 0,71, o ruído das faixas médias vazava 7 a 10 dB acima de 6 kHz.
- **Estalo do slap e do baixo acústico** (Slap Bass2: "falta o ataque"; Acou Bass1): o modelo para no 32º harmônico (8,4 kHz em C4). A onda 36 não tinha nada acima de 12 kHz (régua −20 dB, nosso −70) e a 38 nada acima de 3 kHz no ataque. Mesma camada, só nas faixas de 3 kHz para cima (`LOWEST=4`): abaixo disso são harmônicos, e a diferença de nível entre eles não é ruído.
- **Vibrato** (Sax 2, Bassoon: "diferença no pitch"): o LFO do MT-32 é um triângulo (rampas retas). Ele espera o envelope de altura percorrer T1 a T3 no tempo cheio da tabela, mesmo com profundidade 0 (T 50 sozinho: régua 0,30 s, tabela 0,29 s). Depois sobe de zero até o topo em meio ciclo e então oscila inteiro. O nosso era um seno que começava na hora (`TUNE.lfoGate`, `TUNE.lfoTri`, `lfoTri`). Bassoon: altura dentro de poucos cents da régua nas três notas.
- **Taiko Rim** ("diferença no pitch"): a onda 20 é pouco periódica (0,25), e o modelo a fazia como ruído de faixas. A régua tem picos fixos, de madeira; agora a onda usa os picos medidos, como a 47 da Orche Hit (`PEAK_WAVES`, `WAVE_TONAL[20] = 0.8`). Em C5 os picos caem um a um sobre os da régua; em C3 ainda sobram graves.
- **OneNoteJam ("completamente diferente") e JungleTune ("falta o som que se repete baixinho")**: as ondas 120 a 127 são frases em loop, golpes diferentes um atrás do outro, que repetem a cada 2,05 s (120, 121, 123) ou 2,56 s (125). O levantamento antigo as dava como sons que morrem. Agora elas seguem quadro a quadro, a cada 10 ms: nível, parte tonal, altura e sete faixas (`PCM_FRAMES` em `src/pcm-frames.ts`, de `tools/measure/pcm-frames.mjs`). Só esses dois timbres usam essas ondas. O OneNoteJam segue o ritmo da régua, cerca de 2 dB mais alto.
- **Onda 29 (sax)**: sozinha, a régua começa uns 20 cents abaixo nos primeiros 40 ms, mas a medida de altura oscila demais nessa onda para servir de base, e ela é dividida com Sax 1, Sax 3 e os naipes de metais aprovados. Não mexi.
- **Volume por parcial (desligado)**: o Acou Bass1 sai 3,5 dB alto porque o acerto de nível do timbre é a média dos parciais, e o parcial de síntese sobe ao lado de um PCM; na régua ele soa igual a ele sozinho. Dar a cada parcial o próprio acerto (`TUNE.partLevel`) leva o erro de nível médio dos 59 timbres que misturam PCM e síntese de 1,73 para 1,15 dB e melhora 33. Mas piora 10 (Str Sect 1 e 2, Violin 2, Cello 1, Sitar, Marimba…) e move mais 12 aprovados. Fica desligado.

**Aprovados que mudam**: o vibrato novo move 37 aprovados pela medida de nível e brilho (a fase entre parciais desafinados muda). Somados aos que dividem as ondas 20, 26, 36, 38 e 48, são 43 para reouvir (`index.html?set=reouvir`). Fora dessa lista, nenhum dos 117 aprovados muda acima de 1 dB ou 0,05 oitava.

**Rodada 2 de ouvido (15/12/2026):** Slap Bass2, Piccolo 2, Panpipes e Sax 2 "igual" (121 aprovados). Os outros:

- **Flute 2, "tem um ruído no nosso"**: depois de 30 ms, o agudo da régua é harmônico (63 a 75% da energia de 3 a 10 kHz cai sobre os harmônicos), e o nosso era chiado (31 a 43%). O chiado da onda 26 fica só nos primeiros 24 ms. Na sustentação ainda faltam harmônicos altos: o modelo de picos guarda os 24 mais fortes, e o Flute 1, aprovado, soa assim.
- **BreathPipe, "o ataque ficou com ruído estranho"**: a tabela da onda 48 tinha posto ruído perto de 0 dB nas faixas graves e médias, onde a diferença é de tom e não de ruído. Agora só de 1,5 kHz para cima (`LOWEST=3`), com os buracos da tabela interpolados.
- **JungleTune, "ruído no ataque"**: o chiado da onda 27 ficava 6 a 8 dB acima da régua entre 12 e 90 ms, o que no Panpipes o parcial de síntese escondia. A tabela baixou 6 dB nesse trecho; os dois ficam a 1 a 3 dB da régua.
- **Taiko Rim, "barulho metálico"**: a onda 20 com picos saía 3 a 5 dB acima da régua depois do golpe, e os picos soavam por mais tempo. Os picos agora valem só na altura do Taiko Rim (coarse 53), 1,5 dB abaixo (`PEAKS_AT_COARSE`, `COARSE_TONAL`, `COARSE_DB`, como no Low Bongo). AcouPiano1 e Celesta 1 voltam ao modelo com que foram aprovados.
- **OneNoteJam, "o som é bem diferente"**: a altura de cada quadro saía de um fundamental entre 60 Hz e 2 kHz, mas as frases têm tons de 5,4 e 9,3 kHz (onda 123), e o estimador caía em sub-harmônicos (47, 51, 102 Hz). Agora cada quadro guarda os 4 picos mais fortes (frequência e nível), a parte deles na energia e o resto em sete faixas: um modelo senoidal. Os picos caem sobre os da régua nas quatro ondas, e o nível de cada onda em 2,4 s foi acertado (`WAVE_TRIM`).
- **Bassoon, "o nosso tá meio abafado"** (aberto): o som é o parcial de síntese (quadrada, ressonância 28). Na régua, a ressonância dá um salto acima de ~22: de 14 para 28, o centroide em C3 vai de 196 para 381 Hz, e o nosso quase não muda (211 a 229). Ligar a ressonância forte em todas as larguras de pulso acerta um caso e erra outro (passa do ponto em C4 e no corte 65, fica curto em C5), e mexeria em ~40 parciais aprovados (Oboe, Engl Horn, Harpsi, Recorder, Clarinet 2…). Fica para um estudo do filtro.
- **Acou Bass1, "tem diferença de pitch"** (aberto): a altura da régua sobe ~50 cents nos primeiros 15 ms, e isso some com o envelope do filtro em 0, não com o de altura. É o filtro ressonante varrendo rápido, que desloca a fase do fundamental. O modelo aditivo só mexe na amplitude dos harmônicos, sem fase, então não reproduz.

**Fechamento (15/12/2026):** a rodada 3 voltou com os 7 "igual", e a reaudição dos 42 aprovados que o vibrato e o sopro tinham movido também ficou "igual" (avaliada em conjunto, sem notas por timbre na página). Os 128 timbres e as 30 peças da bateria estão aprovados de ouvido. As pequenas diferenças que sobram (ressonância do Bassoon, fase do filtro no Acou Bass1, nível de alguns timbres) ficam: o objetivo é soar como o MT-32, não copiá-lo.
