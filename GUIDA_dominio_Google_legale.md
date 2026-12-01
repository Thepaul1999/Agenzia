# Dominio, profilo Google, controllo legale

## 1. Dominio proprio
1. Verificate se agenziamonferrato.it è già vostro (l'email info@ lo usa): chiedete a chi ve l'ha creata. Se non c'è, compratelo da un registrar.
2. Vercel > progetto sito-agenzia-2026 > Settings > Domains > Add: scrivete il dominio.
3. Nel pannello del dominio inserite i record che Vercel mostra. Non toccate i record MX (la posta).
4. Vercel > Environment Variables: NEXT_PUBLIC_SITE_URL = https://il-vostro-dominio, poi Redeploy.

## 2. Profilo Google dell'agenzia
1. Andate su https://business.google.com con l'account dell'agenzia.
2. Inserite nome, categoria "Agenzia immobiliare", indirizzo, telefono, sito, orari, foto.
3. Completate la verifica richiesta da Google.
4. Copiate il link del profilo e incollatelo in Area admin > Dati agenzia.

## 3. Da far controllare a un consulente
- Testi di /privacy e /cookie.
- Dati del titolare: ragione sociale, P.IVA, REA, sede, email.
- Fornitori che trattano dati: Vercel (sito), Supabase (database e accessi), Google Maps, OpenStreetMap, WhatsApp, MyMemory (traduzioni dall'area admin). Servono accordi o nomine?
- Trasferimenti di dati fuori dall'UE.
- Quanto tempo conservare i contatti dei clienti.
- Basta l'avviso cookie, con la mappa caricata solo al clic?
- Obblighi del settore: iscrizione come agente immobiliare, assicurazione, classe energetica negli annunci.
