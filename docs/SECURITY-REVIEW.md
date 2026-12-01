# Säkerhetsgranskning av Gatelog

Oberoende granskning (pentest och kodgranskning) av Gatelog i två rundor.

- **Runda 1:** 16-17 november 2026, `main` vid commit `05afbd5`.
- **Runda 2 (omgranskning):** 1 december 2026, `main` vid commit `8891d5c` (alla åtgärder sedan `fbe46eb` plus driftsättningen i `e7d5407`: Dockerfile, `railway.json`, `DATA_DIR`/Railway-volym och automatiskt genererade VAPID-nycklar).

Granskaren har inte ändrat någon kod i appen; bara denna rapport och testskripten i `tests/security/` har lagts till.

## Så läser du resultatet

Det här avsnittet är skrivet för en CISO eller beslutsfattare som inte har läst koden.

**Betygsskalan 1-10.** Varje område får ett betyg där 10 är bästa tänkbara och 9 motsvarar väl säkrade produktionsappar (t.ex. etablerade konsumenttjänster med eget säkerhetsteam). 8 betyder god nivå med enstaka mindre brister. **7 eller lägre betyder att området måste åtgärdas före bred lansering.** 5-6 betyder att det finns brister som en motiverad angripare kan utnyttja utan särskilda förkunskaper, 4 eller lägre att ett centralt löfte till användaren inte hålls.

**Allvarlighetsgrader.**

| Grad | Betydelse i klartext |
|---|---|
| Kritisk | Kan utnyttjas direkt över nätet och ger kontroll över konton, data eller servern. Stoppa lansering. |
| Hög | Bryter ett uttalat skydd för många användare (t.ex. att privata resor hålls privata) eller ger stor skada med litet arbete. Åtgärda före lansering. |
| Medel | Verklig risk men kräver särskilda förutsättningar (konto, delad enhet, viss konfiguration) eller ger begränsad skada. Åtgärda i närtid. |
| Låg | Härdning, försvar i djupet eller avvikelse mot standard (OWASP ASVS) utan känd direkt skada. Planera in. |

**CVSS 3.1.** Branschstandard som räknar fram en poäng 0-10 ur hur ett fel kan utnyttjas (AV = över nätet eller lokalt, AC = svårighet, PR = om angriparen behöver konto, UI = om offret måste göra något) och vad det påverkar (C = sekretess, I = riktighet, A = tillgänglighet, S = om skadan sprider sig utanför komponenten). Vektorn anges för fynd med grad Medel eller högre. CVSS mäter teknisk skada och **underskattar integritetsskador**: att någon kan se var en namngiven person befinner sig just nu ger bara "C:L" (begränsad sekretessförlust) i CVSS. Två fynd har därför graden Hög trots en CVSS-poäng i mellanskiktet; motiveringen står vid fynden. Kontrollbrister (t.ex. saknad loggning eller ofullständig GDPR-export) har ingen meningsfull CVSS-vektor och markeras "ej tillämplig".

**Områdena i klartext.**

| Område | Vad det handlar om |
|---|---|
| S1 Autentisering och sessioner | Inloggning, lösenord, hur länge man är inloggad, utloggning och skydd mot lösenordsgissning. |
| S2 Auktorisering och åtkomstkontroll | Att man bara kan läsa och ändra det man har rätt till, t.ex. inte radera någon annans check-in. |
| S3 Integritet och dataläckage | Att privata profiler, privata och fördröjda check-ins och dold hemmaflygplats verkligen hålls dolda, via alla vägar. |
| S4 Indatavalidering och injektion | Att inmatad text inte kan bli kod (SQL, HTML, sök-syntax) och att servern inte kan luras att anropa interna adresser (SSRF). |
| S5 Filuppladdning och media | Foton: att bara riktiga bilder godtas och att positionsdata (EXIF/GPS) tas bort. |
| S6 Webbläsarsäkerhet | Skydd i webbläsaren: säkerhetsheaders, CSP, XSS, CSRF, CORS, klickkapning, service worker. |
| S7 Tillgänglighet och DoS | Att en användare inte kan göra tjänsten långsam eller otillgänglig för andra. |
| S8 Beroenden, hemligheter och leveranskedja | Tredjepartsbibliotek med kända sårbarheter, läckta nycklar, CI-flödet. |
| S9 Loggning, felhantering och övervakning | Att intrång och missbruk syns i loggar, och att fel inte läcker intern information. |
| S10 Användarytans säkerhet och integritet | Om användaren förstår sina val, varnas i tid och är skyddad på delad enhet. |
| S11 Dataskydd och GDPR | Rätt till insyn, export och radering (art. 15, 17, 20) och information till användaren. |

**Vad som testades.**

- **Runda 1:** all serverkod (cirka 5 400 rader) lästes rad för rad, liksom säkerhetsrelevant klientkod. Semgrep med en lokal regeluppsättning (9 regler) eftersom de publika regelpaketen inte gick att hämta, `npm audit`, genomsökning av hela git-historiken efter hemligheter, licenser och CI. Dynamiska tester i produktionsläge enligt OWASP ASVS 4.0 nivå 2 och OWASP API Security Top 10 2023.
- **Runda 2:** hela diffen sedan runda 1 (89 filer, cirka 3 400 rader) granskades, med fokus på det nya: `gl_media`-cookien för privata foton, idempotensnycklar, växande inloggningsfördröjning, säkerhetsloggen, rensningsjobbet, publik statistik, CSP utan `unsafe-inline`, push-vitlistan, moderatorroll i databasen och driftsättningen. För **varje** fynd från runda 1 gjordes ett försök att kringgå åtgärden, inte bara en kontroll av att testet blivit grönt (versaler och snedstreck i sökvägar, IPv6-adresser, parallella anrop, förfalskade cookies, förväxlingsbara tecken, suffix i värdnamn m.m.). `npm audit` och Semgrep kördes igen, liksom en kontroll av CSP-överträdelser i Chromium på 12 sidor.
- **64 automatiska tester** i `tests/security/` (node:test plus Playwright i riktig Chromium): 58 bekräftar skydd som fungerar och är regressionstester, 6 visar öppna fynd (`todo`).
- **Användarytan** granskades i kod och webbläsare: registrering, integritetsinställningar, integritetspolicy, sessioner, inbjudningar, export, radering och utloggning på delad enhet.

**Vad som INTE testades (begränsningar).**

- Den driftsatta tjänsten på Railway nås inte från granskningsmiljön. Allt testades lokalt i produktionsläge med samma kod. Railways TLS, proxy, volym, backuper och vilka miljövariabler som faktiskt är satta (t.ex. `PUBLIC_URL`, `TRUST_PROXY`, `VITE_PRIVACY_CONTROLLER`) är inte verifierade.
- Att de SHA-pinnade GitHub Actions motsvarar de angivna versionerna kunde inte kontrolleras (ingen åtkomst till GitHubs API från miljön).
- Riktiga push-tjänster användes inte; utskick fångades i testerna.
- Inga last- eller uthållighetstester i stor skala; DoS-bedömningarna bygger på mätning av enskilda och parallella anrop.
- Semgreps publika regelpaket blockerades av nätverksproxyn (HTTP 403); exiftool saknades, så EXIF verifierades med Pillow och egen bytekontroll.
- Safari/iOS, äldre webbläsare och native-skal testades inte.
- Ingen social manipulering och ingen granskning av organisation, avtal eller personuppgiftsbiträdesavtal.

## Sammanfattning (runda 2)

Åtgärderna är genomgående väl gjorda och i de flesta fall djupare än vad runda 1 krävde. **Alla 31 fynd från runda 1 är åtgärdade eller delvis åtgärdade: 26 Åtgärdat, 5 Delvis, 0 Öppet.** Båda Hög-fynden (SEC-01 topplistor, SEC-02 vänförslag) är stängda och håller mot försök att kringgå dem; profil, nivå, märken, utmaningar, streak, användarsök och OG räknar nu bara det tittaren får se. Privata foton kräver en signerad, sessionsbunden cookie, offlinekön är knuten till konto och rensas vid utloggning, push följer sessionen, CSP saknar `unsafe-inline` utan överträdelser i appen, och `npm audit` visar 0 sårbarheter.

Omgranskningen hittade **7 nya fynd: 2 Medel, 5 Låg, inga Hög eller Kritiska.** Det viktigaste (SEC-35) är en bieffekt av åtgärden mot kontospärr: den växande fördröjningen hindrar inte parallella gissningar, och gränserna per IP räknas per fullständig IPv6-adress. En angripare med ett vanligt IPv6-nät (/64) kan därför pröva upp till cirka 1 000 lösenord per konto och kvart, mot 50 i runda 1. Det andra Medel-fyndet (SEC-40) gäller att integritetspolicyn i den byggda produktionsversionen visar platshållare i stället för verklig personuppgiftsansvarig och inte nämner driftleverantören.

**Alla elva områden har nu betyget 7 eller högre; nio av elva har 8 eller högre.** Användarens mål är uppnått. S1 och S11 ligger på 7 på grund av SEC-35 och SEC-40, som båda är små ändringar att åtgärda. Viktat helhetsbetyg: **8/10** (runda 1: 6).

## Poängtabell

| Område | Runda 1 | Runda 2 | Kort motivering (runda 2) |
|---|---|---|---|
| S1 Autentisering och sessioner | 7 | **7** | Moderatorroll i databasen, karenstid för namn, kontospärr borta för kända enheter. Men parallella gissningar och IPv6-rotation ger upp till ~1 000 försök per konto och kvart (SEC-35); lösenordslistan är fortfarande tunn (SEC-12 delvis). |
| S2 Auktorisering och åtkomstkontroll | 8 | **9** | Existensorakel stängda, push-endpoint kan inte tas över från aktiv session, idempotensnycklar isolerade per användare. |
| S3 Integritet och dataläckage | 4 | **8** | Topplistor, förslag, profil, nivå, märken, utmaningar och kort räknar bara synliga check-ins. Rest: flygplats- och landsstatistik (SEC-34) och märkesdatum (SEC-39). |
| S4 Indatavalidering och injektion | 7 | **9** | Push-vitlista håller mot alla prövade kringgåenden, import rensar text, all SQL fortsatt parametriserad. |
| S5 Filuppladdning och media | 7 | **9** | Allt efter bildslut och MPF tas bort, privata foton kräver signerad sessionscookie och cachas bara privat. |
| S6 Webbläsarsäkerhet | 8 | **9** | `style-src 'self'` utan överträdelser, HSTS ett år, inga OG-länkar från Host-headern. Rest: `img-src https:`. |
| S7 Tillgänglighet och DoS | 6 | **8** | Import i satser (ingen blockering) med egen gräns, läsgräns införd. Rest: läsgränsen går att kringgå med versaler och snedstreck (SEC-36). |
| S8 Beroenden, hemligheter, leveranskedja | 7 | **8** | 0 sårbarheter, full audit i CI, Dependabot, CodeQL, SHA-pinnade actions, demoskydd. Rest: containern kör som root, basavbild inte pinnad (SEC-37). |
| S9 Loggning, felhantering, övervakning | 6 | **8** | Strukturerad säkerhetslogg med pseudonymiserad IP, larmflagga för stöldupptäckt, inga lösenord i loggen. Rest: larmet är inte kopplat till någon mottagare (driften), pseudonymiseringen kan radera fel poster i modereringsloggen (SEC-38). |
| S10 Användarytans säkerhet och integritet | 5 | **8** | Offlinekö och push rensas vid utloggning (verifierat i Chromium), integritetsval vid registrering, varning på inbjudningar. Rest: enstaka förväxlingsbara tecken i visningsnamn (SEC-30 delvis). |
| S11 Dataskydd och GDPR | 5 | **7** | Fullständig export, radering med `secure_delete`, gallring och integritetspolicy. Men produktionsbygget visar platshållare som personuppgiftsansvarig och nämner inte driftleverantör eller backuper (SEC-40). |

## Status per fynd

Status: **Åtgärdat** = åtgärden finns, testet är grönt och kringgåendeförsöken misslyckades. **Delvis** = huvudrisken är borta men en rest finns kvar (rest-fyndet står i kolumnen). **Öppet** = inte åtgärdat.

| Id | Grad (R1) | Fynd | Status R2 | Verifiering och rest |
|---|---|---|---|---|
| SEC-01 | Hög | Topplistor visar dolda check-ins | Åtgärdat | Vecka/månad/år, hela tiden, land och vänner räknas på `checkinVisible`; cachen bara för anonym vy. |
| SEC-02 | Hög | Vänförslag avslöjar flygplatsbesök | Åtgärdat | Bara kandidaters publika, publicerade check-ins; privata profiler föreslås inte på flygplats. |
| SEC-03 | Medel | Moderatorroll via användarnamn | Åtgärdat | `users.role`, CLI med säkerhetslogg, reserverade namn och 90 dagars karenstid; `modbob` blir inte moderator. |
| SEC-04 | Medel | Statistik/XP/märken räknar dolda check-ins | Åtgärdat | Profil, nivå, märken, utmaningar, streak, kort, OG och användarsök på tittarens vy; `createdAt` = publiceringstid för andra. Rest: SEC-34, SEC-39. |
| SEC-05 | Låg | Tittarberoende kort cachas publikt | Åtgärdat | `private, no-cache` med token, publikt bara för anonyma svar. |
| SEC-06 | Medel | Blind SSRF via push | Åtgärdat | Vitlista, port 443, inga IP-literaler eller inloggningsdata, 5 s timeout. 8 kringgåendeförsök avvisades. |
| SEC-07 | Medel | Import blockerar servern | Åtgärdat | Satser om 15 ms med `setImmediate`, 5 importer/dygn; mätt blockering under 250 ms. |
| SEC-08 | Medel | GPS i MPF-andrabild | Åtgärdat | Allt efter EOI och APP2-MPF tas bort. |
| SEC-09 | Låg | Privata foton publika | Åtgärdat | Signerad `gl_media` (HttpOnly, Secure, SameSite=Strict, Path=/uploads) kontrolleras mot levande session och synlighet; förfalskad, annans och utloggad cookie ger 404. Rest: publika foton cachas 1 dygn även om check-in:en senare görs privat. |
| SEC-10 | Låg | `unsafe-inline` och kort HSTS | Åtgärdat | Inga CSP-överträdelser på 12 sidor i Chromium; HSTS 1 år. Rest: `img-src https:` finns kvar. |
| SEC-11 | Medel | Offlinekö publiceras under fel konto | Åtgärdat | Ägare per post, rensning vid utloggning, Web Locks och `Idempotency-Key`. Rest: vid serverstyrd utloggning (t.ex. "logga ut alla" från annan enhet) ligger osända poster kvar i IndexedDB tills samma konto loggar in. |
| SEC-12 | Låg | Tunn lösenordslista | **Delvis** | Cirka 100 stammar med siffror/leet blockeras, men `Sverige2026`, `abcdefgh`, `12341234`, `2026Summer` godtas. Väger tyngre nu på grund av SEC-35. |
| SEC-13 | Medel | Push efter utloggning | Åtgärdat | Prenumeration knuten till session, tas bort vid utloggning, "logga ut alla" och stöldupptäckt; klienten avregistrerar. |
| SEC-14 | Medel | Säkerhetshändelser loggas inte | Åtgärdat | 14 händelsetyper, HMAC-pseudonymiserad IP plus /24, `alert: true` för återanvänd refresh-token. Larmmottagare måste sättas upp i driften. |
| SEC-15 | Låg | Trasig cookie ger 500 | Åtgärdat | Ger 401. |
| SEC-16 | Medel | Riktad kontospärr | **Delvis** | Kontospärren kräver nu 1 000 fel och kringgås av känd enhet, men åtgärden har ökat gissningskapaciteten, se nytt fynd SEC-35. |
| SEC-17 | Låg | Existensorakel | Åtgärdat | Avgilla och rapport kontrollerar synlighet. |
| SEC-18 | Låg | Push-övertagning | Åtgärdat | 409 när endpointen hör till en aktiv session. |
| SEC-19 | Medel | Ofullständig export | Åtgärdat | Inställningar, sessioner, notiser, gillningar, blockeringar, rapporter, push, inbjudningar, importer, märken, utmaningar, foton och egen hemmaflygplats. |
| SEC-20 | Låg | Import kringgår textrensning | Åtgärdat | `cleanText` i import och bidi-tecken i `CONTROL`. |
| SEC-21 | Låg | OG från Host-headern | Åtgärdat | Relativa URL:er i produktion utan `PUBLIC_URL`, varning vid start. |
| SEC-22 | Låg | Ingen läsgräns | **Delvis** | 300 per 5 min för sök, användarsök och topplistor, men kringgås med versaler och snedstreck, se SEC-36. |
| SEC-23 | Medel | Integritetspolicy saknas | **Delvis** | `/privacy` finns och är bra, men produktionsbygget visar platshållare, se SEC-40. |
| SEC-24 | Medel | Sårbara beroenden | Åtgärdat | `npm audit`: 0 sårbarheter (produktion och full). |
| SEC-25 | Låg | CI-härdning | Åtgärdat | SHA-pinnade actions, Dependabot, CodeQL, full audit. SHA:ernas äkthet inte verifierad (se begränsningar). |
| SEC-26 | Låg | Demoskript utan produktionsskydd | Åtgärdat | Kräver `--force-production`. Rest: `docs/DEPLOY.md` beskriver hur demodata körs i produktion; kör inte mot den publika tjänsten. |
| SEC-27 | Medel | Radering lämnar data | Åtgärdat | `secure_delete`, WAL-checkpoint, gallring av sessioner, rapporter och modereringslogg, pseudonymisering. Rest: SEC-38, backuper i SEC-40. |
| SEC-28 | Låg | Proxykonfiguration | Åtgärdat | `true`/tal tolkas, varning vid X-Forwarded-For utan `TRUST_PROXY`, OPTIONS räknas inte. |
| SEC-29 | Låg | Inbjudningar ger direkt åtkomst | Åtgärdat | 5 användningar som standard, följförfrågan till privat profil, varningstext. |
| SEC-30 | Låg | Imitation via visningsnamn | **Delvis** | Reserverade ord med normalisering stoppar kyrilliska/grekiska vanliga tecken och fullbredd, men t.ex. `Ԍatelog Team` (U+050C) godtas. |
| SEC-33 | Låg | Förval visas inte vid registrering | Åtgärdat | Förvalen visas och kan ändras i registreringen. |

## Nya fynd i runda 2

### SEC-35 Medel (S1) - Parallella gissningar och IPv6-rotation ger cirka 1 000 försök per konto och kvart
- **CVSS 3.1:** 5.9 `CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N`
- **Var:** `server/src/routes/auth.js` (login: `await setTimeout(pause)` före `bcrypt.compare`), `server/src/auth.js` (`failureGuard`: `accountHardMax` 1 000; `rateLimit` nyckel `ip:${req.ip}`), `server/src/config.js` (`LOGIN_FAIL_ACCOUNT_HARD_MAX`).
- **Problem:** fördröjningen väntar per anrop men begränsar inte samtidiga anrop, så 225 gissningar mot samma konto gick igenom på cirka 30 s utan en enda 429. Gränserna per IP (100 auth-anrop och 10 fel per konto och IP per 15 min) räknas per fullständig adress; med IPv6 har en angripare normalt ett /64 med 2^64 adresser. Den enda kvarvarande kontogränsen är 1 000 fel per 15 minuter, mot 50 i runda 1, alltså upp till cirka 96 000 gissningar per konto och dygn. Tillsammans med den fortfarande tunna lösenordslistan (SEC-12) gör det onlinegissning mot svaga lösenord realistisk.
- **Reproduktion:** `r2-bypass.test.mjs` "SEC-35" (`TRUST_PROXY=1`, 25 adresser i `2001:db8:1:1::/64`, 9 parallella försök vardera: 225 prövade lösenord).
- **Åtgärd:** räkna IPv6 per /64 (och IPv4 per adress) i alla gränser; begränsa samtidiga inloggningsförsök per konto (kö eller lås, ett åt gången); sänk mjuka kontogränsen till t.ex. 100 per kvart innan proof-of-work eller CAPTCHA krävs för nya enheter; behåll undantaget för kända enheter.
- **Ägare:** Backend

### SEC-40 Medel (S11) - Integritetspolicyn i produktion saknar verklig ansvarig, driftleverantör och backuplagring
- **CVSS 3.1:** ej tillämplig (efterlevnad, art. 13 och 28)
- **Var:** `client/src/pages/Privacy/PrivacyPage.jsx:5-6` (standardvärden), `Dockerfile` (sätter inte `VITE_PRIVACY_CONTROLLER`/`VITE_PRIVACY_CONTACT`), `docs/DEPLOY.md`
- **Problem:** byggs klienten utan variablerna, som i Dockerfilen, står "Personuppgiftsansvarig är Gatelog (tjänstens ägare)" och kontakten `integritet@gatelog.app`, en adress vars ägare och brevlåda inte framgår någonstans i repot. Avsnittet "Mottagare" säger att uppgifter inte delas med andra företag, men data lagras hos Railway (personuppgiftsbiträde, amerikanskt bolag, region EU West). Lagringstid för Railways volymbackuper och plattformsloggar nämns inte, så raderade uppgifter kan finnas kvar i backuper utan att användaren informeras.
- **Reproduktion:** `npm run build` och sök i `client/dist/assets/PrivacyPage-*.js` efter "Personuppgiftsansvarig är".
- **Åtgärd:** sätt `VITE_PRIVACY_CONTROLLER` (namn, och organisationsnummer om bolag) och en fungerande kontaktadress som build-argument i Dockerfile/Railway; nämn Railway som biträde med region och överföringsgrund; ange gallring för backuper och loggar; teckna eller acceptera Railways DPA.
- **Ägare:** Bygg (bygget), ansvarig organisation (innehåll och avtal)

### SEC-34 Låg (S3) - Flygplats- och landsstatistik räknar dolda check-ins
- **Var:** `server/src/routes/airports.js` (`airport_stats`, `topAirlines` utan synlighetsfilter), `server/src/routes/explore.js` (`/countries/:code`, `visitors` från `user_countries`), `server/src/og.js` (flygplatskort)
- **Problem:** en privat check-in med 168 h fördröjning från en privat profil ökar direkt `checkins`, `visitors`, `ratingCount`, snittbetyg, delbetyg, `topAirlines` och `classMix` på flygplatsen och `visitors` på landet. Vid små flygplatser och få användare går det att se att "någon flög SK i first till Kiruna nyss, betyg 1". Ingen identitet visas, därför Låg.
- **Reproduktion:** `r2-bypass.test.mjs` "SEC-34".
- **Åtgärd:** räkna publik flygplatsstatistik på publika, publicerade check-ins (som `user_public_stats`) eller visa aggregat först över en tröskel (t.ex. minst 5 besökare).
- **Ägare:** Backend

### SEC-36 Låg (S7) - Läsgränsen kringgås med versaler och avslutande snedstreck
- **Var:** `server/src/app.js` (`READ_LIMITED = /^\/(search|users$|rankings\/|leaderboard|explore\/search)/`)
- **Problem:** Express matchar vägar skiftlägesokänsligt och med valfritt avslutande `/`, men regexen gör det inte. Efter 300 sökningar ger `/api/Search`, `/api/Rankings/users`, `/api/LEADERBOARD` och `/api/users/` fortfarande 200.
- **Reproduktion:** `r2-bypass.test.mjs` "SEC-36".
- **Åtgärd:** lägg gränsen som middleware på respektive router/route i stället för regex på sökvägen, eller använd flaggan `i` och `\/?$`; alternativt `app.set('case sensitive routing', true)` och `strict routing`.
- **Ägare:** Backend

### SEC-37 Låg (S8) - Containern kör som root och basavbilden är inte låst
- **Var:** `Dockerfile`
- **Problem:** inget `USER`, så Node körs som root i containern; `node:22-slim` och `npm install -g npm@11` är inte låsta till digest/exakt version. Ett fel i appen ger då root i containern (och skrivrätt i hela volymen), och byggen är inte reproducerbara.
- **Åtgärd:** `USER node` (med ägarskap på `/data`), basavbild låst med `@sha256:...` och uppdaterad av Dependabot (`docker`-ekosystemet), exakt npm-version eller ingen global uppgradering; överväg `--read-only` rotfilsystem.
- **Ägare:** Bygg

### SEC-38 Låg (S9/S11) - Pseudonymiseringen vid radering kan tömma andra användares poster i modereringsloggen
- **Var:** `server/src/routes/account.js` (`detail LIKE '%"author":"<namn>"%'`)
- **Problem:** `_` är jokertecken i LIKE och användarnamn får innehålla `_`. Raderas kontot `a_b_1` töms även modereringsloggens innehållskopia för `axb_1`. Revisionsspåret för moderering kan alltså förstöras, avsiktligt eller av misstag.
- **Reproduktion:** `r2-bypass.test.mjs` "SEC-38".
- **Åtgärd:** spara författarens id i `moderation_log` (egen kolumn) och pseudonymisera på id; annars `ESCAPE` med `escapeLike` eller `json_extract(detail, '$.author') = ?`.
- **Ägare:** Backend

### SEC-39 Låg (S3) - Märkesdatum kan avslöja när en privat resa gjordes
- **Var:** `server/src/badges.js` (`getBadges` filtrerar nivåer på tittarens vy men visar ägarens `earned_at`)
- **Problem:** en nivå som först nåddes med privata check-ins och senare blir synlig via publika visas för andra med det ursprungliga datumet, dvs. tidpunkten för den privata resan.
- **Reproduktion:** `r2-bypass.test.mjs` "SEC-39".
- **Åtgärd:** för andra än ägaren, visa inget `earnedAt` eller räkna fram datumet ur den synliga check-in som gjorde nivån nåbar.
- **Ägare:** Backend

### Driftsättningen (e7d5407) i övrigt
Utan anmärkning utöver SEC-37 och SEC-40: `.dockerignore` utesluter `.env`, databaser, uppladdningar och `vapid.json`; VAPID-nycklar genereras bara i produktion när en beständig plats finns och skrivs med läge 0600; `JWT_SECRET` genereras av Railway och finns inte i repot; `TRUST_PROXY=1` är rätt för en proxy framför; hälsokontrollen läcker inget utöver antalet flygplatser. Notera att VAPID-nyckeln och databasen ligger på samma volym och följer med i volymbackuper; den som kommer åt en backup kan skicka push till alla prenumeranter.

## Prioriterad åtgärdslista per ägare

Inga områden ligger under 7. Listan gäller de öppna resterna, i prioritetsordning. När ett fynd är åtgärdat: ta bort `todo` i motsvarande test.

### Backend
1. **SEC-35** (S1, Medel) - IPv6 per /64 i alla gränser, ett samtidigt inloggningsförsök per konto, lägre mjuk kontogräns med proof-of-work/CAPTCHA för nya enheter.
2. **SEC-12** (S1, Delvis) - större lista över läckta lösenord (minst 100 000, Bloom-filter eller HIBP k-anonymitet).
3. **SEC-36** (S7, Låg) - läsgräns per route i stället för regex.
4. **SEC-34, SEC-39** (S3, Låg) - publik flygplatsstatistik på synliga check-ins; inga ursprungliga märkesdatum för andra.
5. **SEC-38** (S9/S11, Låg) - pseudonymisering på id i modereringsloggen.
6. **SEC-30** (S10, Delvis) - Unicode TR39-skeleton (confusables.txt) i stället för egen tabell.

### Bygg
1. **SEC-40** (S11, Medel) - `VITE_PRIVACY_CONTROLLER` och fungerande `VITE_PRIVACY_CONTACT` som build-argument; uppdatera policyn med Railway och backupgallring (innehåll från ansvarig organisation).
2. **SEC-37** (S8, Låg) - `USER node`, digest-låst basavbild, Dependabot för Docker.
3. **SEC-11 rest** (S10, Låg) - töm osända poster även vid serverstyrd utloggning, eller kryptera dem med en nyckel som bara finns under sessionen.

### Drift
1. Koppla säkerhetsloggens `alert: true` (återanvänd refresh-token) och toppar av `login_fail`/`rate_limited` till larm.
2. Verifiera i Railway att `PUBLIC_URL`, `TRUST_PROXY=1` och `VAPID_SUBJECT` är satta, att `seed-demo` inte körts mot den publika tjänsten, och att schemalagd backup har en dokumenterad gallringstid.

### Grafik
Inga öppna punkter.

## Körinstruktion

```
npm ci
npm run build                      # klienten behövs för SPA/OG-testerna
node --disable-warning=ExperimentalWarning --test "tests/security/*.test.mjs"
```

`s10-shared-device.test.mjs` kräver dessutom en körande server med demodata och hoppas annars över:

```
export NODE_ENV=production PORT=8795 DB_PATH=/tmp/gatelog-sec.db UPLOAD_DIR=/tmp/gatelog-sec-up \
  JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")
npm run seed:demo -w server -- --force-production   # krävs sedan SEC-26
npm start &
BASE_URL=http://localhost:8795 DB_PATH=/tmp/gatelog-sec.db node --test tests/security/s10-shared-device.test.mjs
```

Senaste körning (1 december 2026): **64 tester, 58 godkända, 6 `todo` (öppna fynd), 0 fel.** Testfiler: `s1-auth`, `s2-access`, `s3-privacy`, `s4-s5-input-upload`, `s6-s7-browser-dos`, `s10-shared-device`, `r2-bypass` (`.test.mjs`), testbilder i `fixtures/`. `helpers.mjs` startar appen i processen med produktionskonfiguration och tillfällig databas; funktionstester höjer inloggningsgränserna och tester med `limits: true` använder produktionens gränser. `MODERATORS` har ingen verkan längre (SEC-03) och ger bara en varning.

## Bilaga A: fynd från runda 1 (oförändrad beskrivning)

Beskrivningarna nedan gäller läget i runda 1 (commit `05afbd5`). Status i runda 2 står i tabellen "Status per fynd". Betygen i rubrikerna är runda 1.

I runda 1 stod testerna för dessa fynd som `todo`; efter åtgärderna är alla gröna och fungerar som regressionstester (körinstruktion ovan).

### A.S1 Autentisering och sessioner (7)

Fungerar (verifierat i `s1-auth.test.mjs`): refresh-cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`; JWT med `alg=none`, fel nyckel, HS512 och manipulerad `sub` avvisas; utloggning, "logga ut alla" och lösenordsbyte slår igenom direkt; återanvänd roterad refresh-token återkallar hela sessionen; samma felmeddelande för okänt konto och fel lösenord, och samma bcrypt-tid via dummy-hash; ny session vid varje inloggning (ingen session fixation); 10 felförsök per konto och IP ger spärr. Inga tokens i URL:er eller loggar.

#### SEC-03 Medel - Moderatorroll knuten till återanvändbart användarnamn
- **CVSS 3.1:** 4.8 `CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N`
- **Var:** `server/src/config.js:62`, `server/src/routes/auth.js:81`, `server/src/routes/social.js:294`
- **Problem:** moderatorer anges som användarnamn i `MODERATORS`. Finns inget konto med namnet (inte skapat ännu eller raderat, användarnamn frigörs vid radering) kan vem som helst registrera det och blir moderator. En moderator ser alla rapporter, och eftersom kommentarer kan rapporteras via id utan synlighetskontroll (SEC-17) kan en kapad moderator läsa innehållet i kommentarer på privata check-ins och radera rapporterat innehåll.
- **Reproduktion:** starta med `MODERATORS=modbob`, `POST /api/auth/register {"username":"modbob",...}` ger `user.isModerator: true` och `GET /api/moderation/reports` ger 200. Test: `s1-auth.test.mjs` "SEC-03".
- **Åtgärd:** lagra roll i databasen (`users.role`) och knyt den till användar-id; sätt via adminkommando, inte via användarnamn. Spärra moderatornamn och nyligen raderade namn från registrering (karenstid).
- **Ägare:** Backend

#### SEC-16 Medel - Riktad kontospärr (lockout-DoS)
- **CVSS 3.1:** 5.3 `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:L`
- **Var:** `server/src/routes/auth.js:132-136`, `server/src/auth.js` (`failureGuard`)
- **Problem:** nyckeln `t:<användarnamn>` spärrar kontot för alla IP-adresser efter 50 felförsök per 15 minuter. Angriparen kan hålla valfritt konto utelåst från offrets egen enhet genom att upprepa 50 gissningar (5 IP-adresser räcker, eftersom varje IP får 100 auth-anrop).
- **Reproduktion:** test `s1-auth.test.mjs` "SEC-16" (med `TRUST_PROXY=1` och `X-Forwarded-For` för att simulera IP-adresser): offret får 429 med rätt lösenord.
- **Åtgärd:** behåll spärr per konto och IP, men ersätt total spärr med ökande fördröjning eller CAPTCHA/proof-of-work per konto; släpp alltid igenom en känd enhet (t.ex. signerad "känd enhet"-cookie eller giltig refresh-cookie).
- **Ägare:** Backend

#### SEC-12 Låg - Lösenordspolicyn känner bara till cirka 70 vanliga lösenord
- **Var:** `server/src/passwords.js:5`
- **Problem:** ASVS 2.1.7 kräver kontroll mot läckta lösenord. `qwerty12`, `football1`, `Summer2026`, `iloveyou1`, `password2`, `Welcome2026` godtas. Rate limiting begränsar onlinegissning, men credential stuffing med läckta listor blir lättare.
- **Reproduktion:** test `s1-auth.test.mjs` "SEC-12".
- **Åtgärd:** använd en lista med minst de 100 000 vanligaste läckta lösenorden (komprimerad Bloom-filter eller k-anonymitet mot HIBP), och mät styrka (zxcvbn) i klienten.
- **Ägare:** Backend

#### SEC-15 Låg - Trasig refresh-cookie ger 500 och stack trace i loggen
- **Var:** `server/src/sessions.js:88` (`decodeURIComponent` utan try/catch)
- **Reproduktion:** `curl -X POST localhost:8795/api/auth/refresh -H 'Cookie: gl_refresh=%E0%A4%A'` ger `500 Internt serverfel` och en felrad med stack i serverloggen. Kan användas för att fylla felloggen. Test: `s1-auth.test.mjs` "SEC-15".
- **Åtgärd:** fånga `URIError` i `parseCookies` och ignorera kakan.
- **Ägare:** Backend

Observation (inget fynd): inom nådatiden på 30 s ger den föregående refresh-token en ny access-token utan att sessionen återkallas. Det är ett medvetet val för flera flikar och acceptabelt.

### A.S2 Auktorisering och åtkomstkontroll (8)

Fungerar (`s2-access.test.mjs`): annan användare får 403/404 på PATCH/DELETE av check-in, foto, kommentar, loungerecension, session, import och inbjudan, och kan inte ladda upp foton på andras check-ins (ägarskap kontrolleras innan filen tas emot). Notiser kan bara markeras som lästa av ägaren. Moderering kräver roll. Massilldelning: `username`, `id`, `password_hash`, `isModerator`, `user_id`, `source`, `publish_at`, `created_at` i PATCH/POST ignoreras. `__proto__`/`constructor` i JSON förorenar inte `Object.prototype`.

#### SEC-17 Låg - Existensorakel för dolda check-ins och kommentarer
- **Var:** `server/src/routes/checkins.js:269-274` (avgilla), `server/src/routes/social.js:271` (rapport av kommentar)
- **Problem:** `DELETE /api/checkins/:id/like` på en privat check-in ger 200 med gilla-antal i stället för 404. `POST /api/reports` med `type: comment` kontrollerar inte att kommentaren är synlig (201 för befintlig, 404 för saknad), vilket låter angripare räkna upp kommentar-id på privata check-ins och, tillsammans med SEC-03, läsa dem.
- **Reproduktion:** test `s2-access.test.mjs` "SEC-17" (två tester).
- **Åtgärd:** använd `visibleCheckin` i avgilla och i rapport av kommentar (kommentarens check-in måste vara synlig för rapportören).
- **Ägare:** Backend

#### SEC-18 Låg - Push-prenumeration kan tas över av annan användare
- **Var:** `server/src/routes/push.js:38` (`ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id`)
- **Problem:** den som känner till en annan användares endpoint-URL kan registrera den på sitt konto; offret slutar få sina notiser. Endpoint-URL:er är svårgissade, därav Låg.
- **Reproduktion:** test `s2-access.test.mjs` "SEC-18".
- **Åtgärd:** byt ägare bara om anroparen bevisar innehav (samma `auth`-nyckel), eller kräv att den gamla raden först tas bort av ägaren.
- **Ägare:** Backend

### A.S3 Integritet och dataläckage (4)

Fungerar (`s3-privacy.test.mjs`): privata, vänner-only och fördröjda check-ins döljs för obehöriga i direktläsning, kommentarer, kort-SVG, flöde, sök (FTS-utdrag), profillistor, karta, flygplatssida och OG-taggar. Vänner-check-in syns för godkänd följare. Dold hemmaflygplats (förval) syns inte i profil, användarsök eller följarlistor. Privat profil ger 403 på alla 11 listvägar och döljs i topplistor. Blockering verkar åt båda håll. Push-payload innehåller bara namn och flygplats. Stammisar räknas bara på publika, publicerade check-ins.

#### SEC-01 Hög - Topplistor per land och period visar privata och fördröjda check-ins (realtidsposition)
- **CVSS 3.1:** 5.3 `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N`. Graden höjd till Hög: läckan avslöjar var en namngiven person befinner sig just nu, för alla användare med publik profil, utan inloggning, och bryter appens uttryckliga löfte "en fördröjning gör att ingen ser var du är just nu" (`client/src/pages/Settings/PrivacySection.jsx:69`).
- **Var:** `server/src/routes/rankings.js:92-96` (periodlistor räknar alla rader i `checkins`), `:88` (land, hela tiden, från `user_airports`). `privacyFilter` döljer bara privata profiler, inte privata check-ins.
- **Problem:** `GET /api/rankings/users?scope=country&country=DK&period=week&metric=checkins` listar användaren direkt efter en check-in med `visibility: private` eller med publiceringsfördröjning. Genom att fråga alla länder (cirka 240 anrop, inga läsgränser, SEC-22) kan man följa en persons resor i realtid. Med `period=all` och `scope=country` avslöjas alla länder man någonsin checkat in i privat.
- **Reproduktion:** test `s3-privacy.test.mjs` "SEC-01". Manuellt: registrera konto (publik profil), checka in privat på CPH, anropa URL:en ovan utloggad.
- **Åtgärd:** räkna topplistor bara på check-ins som är `public`, publicerade (`publish_at <= now`) och inte `source = 'import'` i realtid; för vänner-scope använd `checkinVisible`. Bygg separata förberäknade tabeller för "publik statistik" i stället för `user_stats`/`user_airports`.
- **Ägare:** Backend

#### SEC-02 Hög - Vänförslag avslöjar vilka som besökt en flygplats, även privata profiler och privata check-ins
- **CVSS 3.1:** 4.3 `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N`. Graden höjd till Hög: avslöjar besök på en specifik flygplats för privata profiler med privata check-ins och fördröjning, dvs. de användare som uttryckligen valt högsta skydd.
- **Var:** `server/src/routes/social.js:107-112` (räknar på `user_airports`, som innehåller alla check-ins)
- **Problem:** angriparen checkar in (privat) på en enda flygplats, t.ex. KRN, och `GET /api/me/suggestions` listar alla som också varit där med `sharedAirports`. Genom att radera och göra om check-in (60 per timme) kan man kartlägga besökare flygplats för flygplats.
- **Reproduktion:** test `s3-privacy.test.mjs` "SEC-02": privat profil med `defaultVisibility: private` och 168 h fördröjning föreslås med `sharedAirports: 1`.
- **Åtgärd:** räkna gemensamma flygplatser bara på check-ins som angriparen redan får se (publika och publicerade), exkludera privata profiler som inte följs, och visa inte antal.
- **Ägare:** Backend

#### SEC-04 Medel - Profilstatistik, XP, nivå, märken och användarsök räknar dolda check-ins
- **CVSS 3.1:** 5.3 `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N`
- **Var:** `server/src/routes/users.js:27-53` (stats från `user_stats`, `levelInfo` utanför `canView`), `:143-157` (kort), `server/src/routes/explore.js:165` (`uniqueAirports` i användarsök), `server/src/og.js:339-346` (OG-beskrivning), `server/src/challenges.js:67-75`, `server/src/badges.js` (märken med `earnedAt`)
- **Problem:** `totalCheckins`, `uniqueAirports`, `countries`, XP och nivå ökar direkt vid en privat eller fördröjd check-in. Den som pollar `GET /api/users/<namn>` vet att personen just checkat in, vilket upphäver fördröjningen, och märken som "Nordisk resenär" och utmaningar avslöjar privata resmål. För privata profiler visas XP/nivå ändå, och användarsök visar `uniqueAirports`. Dessutom visas exakt `createdAt` på fördröjda check-ins när de publiceras.
- **Reproduktion:** test `s3-privacy.test.mjs` "SEC-04" (två tester).
- **Åtgärd:** visa för andra bara statistik beräknad på synliga check-ins (separat publik statistik), dölj `levelInfo`, `streak` och märken när `canView` är falsk, ta bort `uniqueAirports` ur användarsök för privata profiler, och visa `publishAt` i stället för `createdAt` för andra än ägaren.
- **Ägare:** Backend

#### SEC-05 Låg - Tittarberoende statistikkort cachas publikt
- **Var:** `server/src/routes/users.js:167`, `:246`
- **Problem:** `/api/users/:u/card` och `card.svg` sätts till `Cache-Control: public, max-age=300` men innehållet beror på tittaren (följare ser vänner-check-ins) och headern sätts före behörighetskontrollen. Bakom en delad cache/CDN kan en följares vy serveras till andra. Saknar `Vary: Authorization`.
- **Reproduktion:** test `s3-privacy.test.mjs` "SEC-05".
- **Åtgärd:** `private, no-cache` när anropet har token; publik cache bara för anonyma svar, eller beräkna korten alltid som anonym tittare.
- **Ägare:** Backend

### A.S4 Indatavalidering och injektion (7)

Fungerar (`s4-s5-input-upload.test.mjs`): 14 SQL- och FTS5-nyttolaster mot 5 sökvägar plus manipulerade `sort`, `metric`, `category`, `scope`, `iata` och `minRating` ger aldrig 500 och inga data ändras. All SQL är parametriserad; Semgrep hittade 72 mallsträngar i SQL och samtliga interpolerar bara konstanter eller vitlistade kolumnnamn (manuellt genomgånget). XSS i visningsnamn och kommentar escapas i OG-sidor och SVG-kort. `X-Request-Id` valideras. CSV-formler lagras som text och exporten är JSON, så CSV-injektion i export är inte möjlig. Användarnamn begränsas till `[a-z0-9_]`, vilket också stoppar header-injektion i `Content-Disposition`.

#### SEC-06 Medel - Blind SSRF via push-endpoint
- **CVSS 3.1:** 6.1 `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:N/I:L/A:L`
- **Var:** `server/src/routes/push.js:8-15` (godtar alla `https:`-URL:er), `server/src/push.js:161-186` (POST vid varje notis)
- **Problem:** servern skickar en POST till prenumerationens endpoint vid varje notis. `https://127.0.0.1:6379/`, `https://169.254.169.254/...`, `https://localhost:8795/api/auth/logout-all`, `https://10.0.0.5/admin`, `https://[::1]/` och godtyckliga externa adresser godtas. Med 10 prenumerationer per konto och notiser som utlöses av andra (gilla, följ) kan servern användas för att nå interna tjänster, portskanna (fel räknas och syns i tidsbeteende) och förstärka trafik mot tredje part.
- **Reproduktion:** test `s6-s7-browser-dos.test.mjs` "SEC-06". Manuellt: `POST /api/push/subscriptions {"endpoint":"https://169.254.169.254/latest/meta-data/","keys":{...}}` ger 201; nästa notis skickas dit.
- **Åtgärd:** vitlista kända push-tjänster (`fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`, `web.push.apple.com`, `*.push.apple.com`), avvisa IP-literaler och privata adresser efter DNS-uppslag, och sätt timeout.
- **Ägare:** Backend

#### SEC-20 Låg - CSV-import kringgår textrensningen
- **Var:** `server/src/routes/imports.js:110`
- **Problem:** kommentarer från import går inte genom `cleanText`, så kontrolltecken (inklusive FTS-markörerna `\u0001`/`\u0002`) och riktningstecken (`‮`) lagras. Ingen XSS (klienten renderar `snippetParts` som text), men förfalskade sökmarkeringar och omvänd text för vilseledning blir möjliga. Riktningstecken rensas inte heller i övriga vägar.
- **Reproduktion:** test `s4-s5-input-upload.test.mjs` "SEC-20".
- **Åtgärd:** kör `cleanText` på importerade kommentarer och utöka `CONTROL` med Unicode-riktningstecken (U+202A-202E, U+2066-2069).
- **Ägare:** Backend

### A.S5 Filuppladdning och media (7)

Fungerar: bildtyp avgörs av magic bytes (SVG och HTML avvisas oavsett Content-Type), max 5 MB (413), slumpade filnamn med strikt regex, inga sökvägar från användaren, `/uploads` serveras med `nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` och `CORP: same-origin`, så en JPEG/HTML-polyglot kan inte köras. EXIF med GPS och kameramodell tas bort ur JPEG (APP1), PNG (`eXIf`, `tEXt` m.fl.) och WEBP (`EXIF`, `XMP`); verifierat med Pillow-skapade testbilder i `tests/security/fixtures/`.

#### SEC-08 Medel - GPS-EXIF i inbäddad andrabild (MPF/data efter bildslut) behålls
- **CVSS 3.1:** 5.3 `CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:N/A:N`
- **Var:** `server/src/routes/photos.js:92` (allt från första SOS-markören till filslut kopieras orört)
- **Problem:** moderna mobilkameror sparar JPEG med flera bilder (MPF, t.ex. djupkarta eller Ultra HDR-förstärkning) efter den första bildens slutmarkör. Den andra bilden kan ha egen EXIF. Allt efter SOS behålls, så GPS-koordinater i en andrabild publiceras. Hur ofta riktiga telefoner skriver GPS i andrabilden verifierades inte; risken bekräftades med en konstruerad fil.
- **Reproduktion:** test `s4-s5-input-upload.test.mjs` "SEC-08" med `fixtures/mpf.jpg`: lagrad fil innehåller `Exif\0\0` och kameramodellen.
- **Åtgärd:** klipp filen efter första EOI (`FFD9`) efter skanningsdata, ta bort APP2-MPF, eller ännu hellre avkoda och koda om bilden (t.ex. sharp) vilket även löser dimensionsbomber.
- **Ägare:** Backend

#### SEC-09 Låg - Foton på privata check-ins är publika URL:er med lång publik cache
- **Var:** `server/src/routes/photos.js:155` (`maxAge: '7d', immutable`, ingen behörighetskontroll)
- **Problem:** foton nås av vem som helst som har URL:en (128 bitars slump). En URL som en gång delats eller setts av en följare fortsätter fungera efter att check-in blivit privat, och `public, immutable` gör att mellanliggande cachar behåller den i 7 dagar även efter radering.
- **Reproduktion:** test `s4-s5-input-upload.test.mjs` "SEC-09".
- **Åtgärd:** servera foton för ej publika check-ins via en behörighetskontrollerad väg eller kortlivade signerade URL:er, och använd `private` cache.
- **Ägare:** Backend

### A.S6 Webbläsarsäkerhet (8)

Fungerar (`s6-s7-browser-dos.test.mjs`): `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` plus `X-Frame-Options: DENY` (klickkapning), `nosniff`, `Referrer-Policy: no-referrer`, `COOP`/`CORP same-origin`, `Permissions-Policy`, HSTS i produktion, ingen `X-Powered-By`. Ingen CORS i produktion. API:t kräver Bearer-token och refresh-cookien är SameSite=Strict och begränsad till `/api/auth`, så CSRF är inte möjligt. Klienten använder ingen `innerHTML`/`dangerouslySetInnerHTML` (sökutdrag renderas som React-noder), access-token ligger bara i minnet och gammal token i localStorage migreras bort. Service workern cachar aldrig `/api` eller `/uploads`, så privata svar delas inte mellan användare via SW-cachen. Ingen open redirect hittades (`location.state` kan inte styras från URL).

#### SEC-10 Låg - `style-src 'unsafe-inline'` och för kort HSTS
- **Var:** `server/src/app.js:33`, `:57`
- **Problem:** inline-stilar tillåts (möjliggör CSS-injektion och dataexfiltrering via stilar om HTML-injektion någon gång uppstår). HSTS `max-age=15552000` (180 dagar) understiger ASVS 14.4.5 (minst 15724800) och kraven för preload (ett år). `img-src https:` tillåter bilder från alla domäner.
- **Reproduktion:** test `s6-s7-browser-dos.test.mjs` "SEC-10".
- **Åtgärd:** flytta inline-stilar (`style={{...}}`) till klasser eller använd nonce/hash; HSTS `max-age=31536000; includeSubDomains; preload`; begränsa `img-src` till `'self' data: blob:`.
- **Ägare:** Grafik (stilar), Backend (headers)

#### SEC-21 Låg - Open Graph-taggar byggs från Host-headern
- **Var:** `server/src/app.js:165`
- **Problem:** utan `PUBLIC_URL` blir `og:url` och `og:image` den adress angriparen anger i Host. Med en cache framför servern kan förhandsvisningar förgiftas att peka på en annan domän (phishing via delningslänkar).
- **Reproduktion:** test `s6-s7-browser-dos.test.mjs` "SEC-21" (`Host: evil.example` ger `http://evil.example/...` i taggarna).
- **Åtgärd:** kräv `PUBLIC_URL` när `NODE_ENV=production` (vägra starta annars, som för `JWT_SECRET`).
- **Ägare:** Backend

### A.S7 Tillgänglighet, DoS och rate limiting (6)

Fungerar: skrivgränser per användare (allmän 300/15 min, check-in 60/h, foto 20/h m.fl.), 61:a check-in ger 429 (testat), JSON-gräns 50 kB, sökning begränsar offset till 1 000 och tokens till 10, paginering har maxgränser, notis-id max 500.

#### SEC-07 Medel - Import blockerar servern och saknar egen gräns
- **CVSS 3.1:** 6.5 `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:H`
- **Var:** `server/src/routes/imports.js:137-162`
- **Problem:** en import på 850 kB (5 000 rader, 10 000 check-ins) körs synkront och blockerade händelseloopen **964-1 079 ms** i mätningarna; under den tiden svarar servern inte någon. Importen omfattas bara av den allmänna gränsen (300 skrivningar/15 min), så ett konto kan blockera servern cirka 5 av 15 minuter och lägga till 3 miljoner rader per kvart. Datum kan varieras för att undgå dubblettkontrollen.
- **Reproduktion:** test `s6-s7-browser-dos.test.mjs` "SEC-07".
- **Åtgärd:** egen gräns (t.ex. 5 importer/dygn och tak på totalt antal check-ins per konto), dela upp insättningen i batchar med `setImmediate` mellan, eller kör i worker thread.
- **Ägare:** Backend

#### SEC-22 Låg - Ingen rate limit på läsande endpoints
- **Var:** `server/src/app.js:231-234` (gränser bara för skrivande metoder)
- **Problem:** 400 sökningar i följd gav aldrig 429. Underlättar skrapning, uppräkning av användare (`GET /api/users?q=` utan söktext listar alla) och automatisering av SEC-01.
- **Reproduktion:** test `s6-s7-browser-dos.test.mjs` "SEC-22".
- **Åtgärd:** generös läsgräns per IP/användare (t.ex. 600/min) och striktare för sök och topplistor.
- **Ägare:** Backend

#### SEC-28 Låg - Proxykonfiguration som lätt blir fel
- **Var:** `server/src/app.js:111`, `server/.env.example`
- **Problem:** `TRUST_PROXY=true` får servern att krascha vid start (`invalid IP address: true`). Utelämnas variabeln bakom en reverse proxy delar alla användare samma IP, och auth-gränsen 100/15 min blir en global gräns som en enda angripare kan förbruka. OPTIONS-anrop till `/api/auth` räknas också mot auth-gränsen.
- **Åtgärd:** tolka `true`/`false`, varna vid start i produktion om `X-Forwarded-For` förekommer utan `TRUST_PROXY`, låt OPTIONS passera gränsen.
- **Ägare:** Backend

### A.S8 Beroenden, hemligheter och leveranskedja (7)

Fungerar: inga nycklar, lösenord eller `.env`-filer i någon av 59 commits; `server/data/vapid.json` är gitignorerad; `JWT_SECRET` krävs (minst 32 tecken) i produktion; låsfil och `npm ci` i CI; workflow med `permissions: contents: read` och inga hemligheter. Licenser för 140 produktionspaket: MIT, ISC, BSD-3, Apache-2.0 och MPL-2.0 (fil-copyleft, inget hinder för en webbtjänst). Semgrep: 4 träffar för hårdkodade hemligheter, alla ofarliga (dev-nyckel som vägras i produktion, demolösenord, testskript).

#### SEC-24 Medel - Kända sårbarheter i beroenden
- **CVSS 3.1:** ej tillämplig sammantaget (se respektive advisory)
- **Var:** `client/package.json`
- **Problem:** `npm audit` (full): 7 sårbarheter, 2 kritiska (`vitest` 3.2.4 via `tinypool` 1.1.1, prototype pollution till RCE), 1 hög (`vite` 5.4.21 med 8 advisories, bl.a. dev-serverns fil- och förfrågningsläckor), 4 medel. Produktion (`--omit=dev`): `react-router-dom` 6.30.6, medel (open redirect via backslash i `Link`/`useNavigate`; appen skickar inte användarstyrd text dit, men kräver uppgradering). CI kör `npm audit --omit=dev --audit-level=high` och missar därför dev-sårbarheterna helt.
- **Åtgärd:** uppgradera `vitest` till 4.x, `vite` till 6.4.4 eller senare och `react-router-dom` till 7.18 eller senare; kör full audit i CI med `--audit-level=critical` som minimum.
- **Ägare:** Bygg

#### SEC-25 Låg - CI-härdning
- **Var:** `.github/workflows/ci.yml`
- **Problem:** actions pinnas på taggar (`actions/checkout@v4`), inte commit-SHA; ingen Dependabot/Renovate, ingen CodeQL eller hemlighetsskanning; `npx playwright install` hämtar binärer utan versionslås utöver paketet.
- **Åtgärd:** pinna actions på SHA, lägg till `dependabot.yml` för npm och actions, aktivera CodeQL och secret scanning.
- **Ägare:** Bygg

#### SEC-26 Låg - Demoskriptet saknar skydd mot produktion
- **Var:** `server/scripts/seed-demo.js:12`
- **Problem:** körs det mot produktionsdatabasen skapas konton med känt lösenord (`demo1234`) och befintliga konton med namnen `oliver`, `anna`, `mads`, `sarah`, `lena` raderas.
- **Åtgärd:** vägra köra när `NODE_ENV=production` utan uttrycklig flagga.
- **Ägare:** Backend

### A.S9 Loggning, felhantering och övervakning (6)

Fungerar: en JSON-rad per anrop med request-id, metod, väg **utan query-sträng**, status, tid och användar-id; inga lösenord, tokens eller kommentarer loggas. 500-svar innehåller bara `requestId`, stack trace stannar i serverloggen. Felaktig JSON ger 400, för stor kropp 413. Moderatorbeslut sparas i `moderation_log`.

#### SEC-14 Medel - Säkerhetshändelser loggas inte
- **CVSS 3.1:** ej tillämplig (kontrollbrist, ASVS 7.1-7.2)
- **Var:** `server/src/app.js:61-79`, `server/src/routes/auth.js`, `server/src/sessions.js`
- **Problem:** misslyckade inloggningar, kontospärrar, upptäckt återanvändning av refresh-token (stöld), lösenordsbyte, "logga ut alla", kontoradering och 429 loggas inte som egna händelser, och klientens IP-adress saknas i loggraderna. Brute force, credential stuffing och kapade sessioner går därför inte att upptäcka eller utreda i efterhand, och det finns inget larm.
- **Åtgärd:** logga säkerhetshändelser med typ, användar-id, IP (pseudonymiserad efter en tid) och request-id; larma på återanvänd refresh-token och toppar i 401/429. Dokumentera lagringstid.
- **Ägare:** Backend

(SEC-15 under S1 hör också hit.)

### A.S10 Användarytans säkerhet och integritet (5)

Fungerar: integritetsval samlade under Inställningar > Integritet med förklarande text; skyddade förval för nya konton (1 h fördröjning, dold hemmaflygplats); synlighetsväljare vid check-in med hänvisning till förvalen; "syns för andra ..." på egna fördröjda check-ins; inloggade enheter listas med OS och webbläsare och kan loggas ut en och en; "logga ut alla" fungerar (testat); radering kräver lösenord; användarnamn begränsade till `[a-z0-9_]`, vilket stoppar homoglyfer i användarnamn.

#### SEC-11 Medel - Offlinekön överlever utloggning och publiceras under nästa konto
- **CVSS 3.1:** 5.3 `CVSS:3.1/AV:L/AC:H/PR:N/UI:R/S:U/C:H/I:L/A:N`
- **Var:** `client/src/lib/auth.jsx:33-46` (utloggning rensar inte utkorgen), `client/src/lib/offlineQueue.js:36-113` (posterna saknar ägare)
- **Problem:** på en delad enhet ligger användare A:s köade check-ins (kommentar, betyg, foton) kvar i IndexedDB efter utloggning och skickas när B loggar in, **som B:s check-ins**. A:s privata innehåll hamnar på B:s konto och B kan läsa det. Under testkörningarna observerades också att en köpost skickades två gånger (check-in 49 och 50), dvs. kön kan ge dubbletter.
- **Reproduktion:** `s10-shared-device.test.mjs` (Playwright mot server med demodata): `anna` köar en check-in offline och loggar ut, `mads` loggar in; check-in med markören skapades med `username: mads`.
- **Åtgärd:** spara användar-id på varje köpost och skicka bara poster som tillhör inloggad användare; vid utloggning fråga "Du har N osända check-ins - radera eller behåll till nästa inloggning som du?" och töm annars kön. Lås flush så att samma post inte skickas två gånger (idempotensnyckel som servern respekterar).
- **Ägare:** Bygg (klient), Backend (idempotensnyckel)

#### SEC-13 Medel - Push-notiser fortsätter efter utloggning
- **CVSS 3.1:** 4.0 `CVSS:3.1/AV:L/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N`
- **Var:** `client/src/lib/auth.jsx:39-46` (anropar inte `disablePush`), `server/src/routes/auth.js:161-174` och `:210-222` (utloggning, "logga ut alla" och lösenordsbyte tar inte bort prenumerationer)
- **Problem:** efter utloggning, även efter "logga ut alla" eller lösenordsbyte efter misstänkt intrång, fortsätter enheten få A:s notiser med namn på personer och flygplatser. På delad enhet ser nästa användare dem; en stulen enhet fortsätter få notiser.
- **Åtgärd:** avregistrera push i klienten vid utloggning; koppla prenumerationer till session (`session_id`) och ta bort dem när sessionen återkallas.
- **Ägare:** Bygg, Backend

#### SEC-29 Låg - Inbjudningslänkar ger direkt tillgång till vänner-innehåll
- **Var:** `server/src/routes/invites.js:214-225`, `client/src/pages/Settings/InviteSection.jsx:51-80`
- **Problem:** en inbjudan ger ömsesidig, godkänd följning utan att mottagaren granskas, 25 användningar och 90 dagar som standard. Delas länken publikt (dela-knappen gör det enkelt) kan vem som helst se vänner-check-ins, och för en privat profil kringgås förfrågningsflödet. Texten nämner följningen men varnar inte för spridning.
- **Åtgärd:** standard 1-5 användningar, varning vid delning, och för privata profiler skapa en följförfrågan som inbjudaren godkänner.
- **Ägare:** Backend, Bygg

#### SEC-30 Låg - Visningsnamn kan imitera andra eller tjänsten
- **Var:** `server/src/routes/auth.js:98`, `:186`
- **Problem:** visningsnamn får vara vilken Unicode-text som helst (40 tecken), t.ex. "Gatelog Support" eller ett annat konto med kyrilliska tecken, och används som rubrik i OG-förhandsvisningar. Phishingrisk vid delade länkar.
- **Åtgärd:** spärra reserverade ord (Gatelog, moderator, support, admin), normalisera förväxlingsbara tecken (Unicode TR39), visa alltid `@användarnamn` bredvid visningsnamnet i delningsbilder.
- **Ägare:** Backend, Grafik

#### SEC-33 Låg - Integritetsförval visas inte vid registrering
- **Var:** `client/src/pages/Auth/RegisterPage.jsx`
- **Problem:** servern skickar valda integritetsinställningar i registreringssvaret "så att klienten kan bekräfta dem", men registreringssidan visar inte vad som gäller (publik profil, publika check-ins efter 1 h). Användaren varnas inte heller före första publiceringen.
- **Åtgärd:** kort sammanfattning med länk till Integritet efter registrering och vid första check-in.
- **Ägare:** Bygg

### A.S11 Dataskydd och GDPR (5)

Fungerar: export (`GET /api/me/export`, `no-store`), radering med lösenord och kaskad i databasen, filer raderas, notiser och relationer försvinner, användaren kan ändra synlighet i efterhand. Datakällor och licenser redovisas under "Om Gatelog".

#### SEC-19 Medel - Exporten är ofullständig (art. 15 och 20)
- **CVSS 3.1:** ej tillämplig (efterlevnad)
- **Var:** `server/src/routes/account.js:72-96`
- **Problem:** exporten saknar inställningar, sessioner (med enhetsinformation), notiser, givna gillamarkeringar, blockeringar, inskickade rapporter, push-prenumerationer, inbjudningar, importhistorik, märken, utmaningar och XP. Egen hemmaflygplats saknas om den är dold (exporten använder den publika vyn). Foton finns bara som URL:er.
- **Reproduktion:** test `s3-privacy.test.mjs` "SEC-19".
- **Åtgärd:** exportera alla tabeller med användarens id, använd ägarvyn, bifoga foton (zip) och dokumentera formatet.
- **Ägare:** Backend

#### SEC-23 Medel - Integritetspolicy och information saknas
- **CVSS 3.1:** ej tillämplig (efterlevnad, art. 12-14)
- **Var:** klienten saknar sida för integritetspolicy, villkor och kontakt; "Om Gatelog" (`client/src/pages/About/AboutPage.jsx`) innehåller bara datakällor
- **Problem:** användaren får ingen information om personuppgiftsansvarig, ändamål, rättslig grund, lagringstider, mottagare (push-tjänster hos Google/Mozilla/Apple), rättigheter eller hur man klagar. Platsdata (var och när man reser) är integritetskänslig och kräver tydlig information.
- **Åtgärd:** integritetspolicy och kontaktväg länkad från registrering, inställningar och sidfot; rapportera i registerförteckningen.
- **Ägare:** Bygg (sida), ansvarig organisation (innehåll)

#### SEC-27 Medel - Radering lämnar kvar personuppgifter
- **CVSS 3.1:** ej tillämplig (efterlevnad, art. 17)
- **Var:** `server/src/routes/social.js:333-344` (`moderation_log.detail` med innehållskopia), `server/src/db/schema.js` (ingen `secure_delete`), `sessions`-tabellen
- **Problem:** raderat innehåll som modererats ligger kvar som kopia i `moderation_log` utan gallring; rapporter om en raderad användare finns kvar; SQLite skriver inte över raderade sidor (`PRAGMA secure_delete` av) så data finns kvar i databasfil och WAL tills `VACUUM`; återkallade och utgångna sessioner med user agent rensas aldrig. Backuprutiner är okända.
- **Åtgärd:** gallringsjobb (sessioner efter utgång, moderationslogg efter fastställd tid), `PRAGMA secure_delete = ON` eller periodisk `VACUUM`, pseudonymisera rapporter efter radering, dokumentera backupens gallring.
- **Ägare:** Backend
