import type { Language } from "@/lib/i18n";

export interface FaqEntry {
  id: string;
  q: Record<Language, string>;
  a: Record<Language, string>;
}

export const SPRINT3_FAQS: FaqEntry[] = [
  {
    id: "faq-passport",
    q: {
      kiny: "Ikarita y'Ubwizerwe mu Gukodesha ni iki?",
      eng: "What is the Verified Rental Passport?",
      fre: "Qu'est-ce que le Passeport Locatif Vérifié ?",
      kisw: "Pasipoti ya Uaminifu wa Kukodi ni nini?",
    },
    a: {
      kiny: "Ni inyandiko y'ikoranabuhanga igaragaza amateka y'ubwishyu bw'ubukode, amanota y'icyizere n'ubwemezi bwa KYC, ikoreshwa n'abakodesha, ba nyir'inzu na banki ku bwemezi.",
      eng: "A digital record of verified rent payment history, Trust Score and KYC status, shared with landlords and banks only with the tenant's consent.",
      fre: "Un dossier numérique de l'historique vérifié des paiements de loyer, du score de confiance et du KYC, partagé uniquement avec consentement.",
      kisw: "Rekodi ya dijitali ya historia ya malipo ya kodi, Alama za Uaminifu na KYC, inayoshirikiwa kwa ridhaa tu.",
    },
  },
  {
    id: "faq-consent",
    q: {
      kiny: "PIN y'ibare 6 yo kwemeza ikora ite?",
      eng: "How does the 6-digit consent PIN work?",
      fre: "Comment fonctionne le code PIN de consentement à 6 chiffres ?",
      kisw: "PIN ya ridhaa ya tarakimu 6 inafanyaje kazi?",
    },
    a: {
      kiny: "Umupangayi aha nyir'inzu cyangwa banki PIN ye y'ibare 6 kugira ngo yemere kugenzura raporo ye. Buri kugenzura kandikwa mu bitabo by'igenzura hamwe n'izina n'igihe, ku Itegeko N° 058/2021.",
      eng: "The tenant shares a 6-digit approval PIN to authorise a specific check. Every access is recorded in the audit log with the requester's name and timestamp under Law N° 058/2021.",
      fre: "Le locataire communique un PIN à 6 chiffres pour autoriser une vérification précise. Chaque accès est journalisé avec le nom et l'horodatage (Loi N° 058/2021).",
      kisw: "Mpangaji hushiriki PIN ya tarakimu 6 kuidhinisha ukaguzi. Kila ufikiaji unarekodiwa kwa jina na muda chini ya Sheria N° 058/2021.",
    },
  },
  {
    id: "faq-ussd",
    q: {
      kiny: "Nshobora kwishyura ubukode nta interineti?",
      eng: "Can I pay rent without internet?",
      fre: "Puis-je payer mon loyer sans internet ?",
      kisw: "Naweza kulipa kodi bila intaneti?",
    },
    a: {
      kiny: "Yego. Fata *801*909# kuri telefoni isanzwe, ukurikize amabwiriza ya USSD Gatouche, hanyuma ubone Inyemezabwishyu yemejwe ifite kode yemewe kuri inzutrust.rw/verify.",
      eng: "Yes. Dial *801*909# on any button phone, follow the USSD Gatouche menu and receive a verified receipt code checkable at inzutrust.rw/verify.",
      fre: "Oui. Composez *801*909# sur un téléphone classique, suivez le menu USSD Gatouche et recevez un reçu vérifiable sur inzutrust.rw/verify.",
      kisw: "Ndiyo. Piga *801*909# kwenye simu ya kawaida, fuata menyu ya USSD Gatouche na upate risiti inayoweza kuthibitishwa kwenye inzutrust.rw/verify.",
    },
  },
  {
    id: "faq-bank",
    q: {
      kiny: "Icyemezo cya banki ni amanota ya CRB?",
      eng: "Is the bank integrity certificate a CRB score?",
      fre: "Le certificat bancaire est-il un score CRB ?",
      kisw: "Cheti cha benki ni alama za CRB?",
    },
    a: {
      kiny: "Oya. Ni amakuru yuzuzanya y'imyitwarire y'ubwishyu bw'ubukode (Non-CRB), atangwa gusa n'ubwemezi bw'umupangayi kugira ngo afashe gusuzuma inguzanyo.",
      eng: "No. It is complementary non-CRB rental behavioral data released only with applicant consent to support loan assessment, not a credit bureau score.",
      fre: "Non. Il s'agit de données comportementales complémentaires (Non-CRB), communiquées avec consentement pour appuyer l'analyse de crédit, et non d'un score de bureau de crédit.",
      kisw: "Hapana. Ni taarifa za ziada za tabia ya malipo (Si CRB), zinazotolewa kwa ridhaa kusaidia tathmini ya mkopo, si alama za ofisi ya mikopo.",
    },
  },
  {
    id: "faq-fee",
    q: {
      kiny: "Ni izihe ntengo zishyurwa kuri buri serivisi?",
      eng: "What fees apply for verification services?",
      fre: "Quels frais s'appliquent aux vérifications ?",
      kisw: "Ada gani zinatumika kwa ukaguzi?",
    },
    a: {
      kiny: "Kwishyura ubukode: 2,000 RWF yo kugenzura; raporo y'umupangayi: 1,000 RWF; igenzura rya banki: 3,000 RWF. Amafaranga yose andikwa mu nyandiko zemejwe.",
      eng: "Rent payment verification: 2,000 RWF; landlord passport report: 1,000 RWF; institutional bank integrity check: 3,000 RWF. All charges are itemised on verified records.",
      fre: "Vérification de paiement : 2 000 RWF ; rapport passeport : 1 000 RWF ; vérification bancaire : 3 000 RWF. Tous les frais figurent sur les documents vérifiés.",
      kisw: "Uthibitishaji wa malipo: 2,000 RWF; ripoti ya pasipoti: 1,000 RWF; ukaguzi wa benki: 3,000 RWF. Ada zote zinaandikwa kwenye nyaraka zilizothibitishwa.",
    },
  },
  {
    id: "faq-owner",
    q: {
      kiny: "Nyir'inzu ashobora kongeraho amaduka n'inzu nshya?",
      eng: "Can a landlord add new shops and apartments?",
      fre: "Un propriétaire peut-il ajouter de nouvelles boutiques et appartements ?",
      kisw: "Mmiliki anaweza kuongeza maduka na nyumba mpya?",
    },
    a: {
      kiny: "Yego. Mu gice cya 10, hitamo inzu cyangwa isoko, shiraho igoro, hanyuma wongereho inzu, iduka, ibiro cyangwa akabanda hamwe n'ubukode n'ikiguzi cy'ibikorwa.",
      eng: "Yes. In Screen 10, create a residential compound or commercial plaza, configure floors, then add apartments, houses, shops, offices or market stalls with rent and service charges.",
      fre: "Oui. À l'écran 10, créez une résidence ou une galerie, configurez les étages, puis ajoutez appartements, maisons, boutiques, bureaux ou stands avec loyer et charges.",
      kisw: "Ndiyo. Katika Skrini ya 10,unda makazi au soko, weka ghorofa, kisha ongeza nyumba, duka, ofisi au kibanda pamoja na kodi na ada za huduma.",
    },
  },
  {
    id: "faq-reports",
    q: {
      kiny: "Nshobora kubona raporo ya RRA cyangwa icyemezo cya banki?",
      eng: "Can I export RRA tax and bank income reports?",
      fre: "Puis-je exporter les rapports RRA et bancaires ?",
      kisw: "Naweza kupakua ripoti za RRA na benki?",
    },
    a: {
      kiny: "Yego. Mu gice cya 11, manura PDF y'Itangazo ry'Ubukode rya RRA cyangwa Icyemezo cy'Inyungu kuri Banki, byose bishingiye ku bwishyu bwemejwe.",
      eng: "Yes. Screen 11 exports both the RRA Rental Tax Statement PDF and the Bank Loan Income Proof PDF directly from verified collection records.",
      fre: "Oui. L'écran 11 exporte en PDF l'état fiscal RRA et la preuve de revenus bancaire à partir des encaissements vérifiés.",
      kisw: "Ndiyo. Skrini ya 11 inapakua PDF ya Taarifa ya Kodi ya RRA na Uthibitisho wa Mapato kwa Benki kutokana na malipo yaliyothibitishwa.",
    },
  },
  {
    id: "faq-support",
    q: {
      kiny: "Nigute nshobora gutanga igitekerezo cyangwa kubaza ubufasha?",
      eng: "How do I contact support or send a suggestion?",
      fre: "Comment contacter le support ou envoyer une suggestion ?",
      kisw: "Ninavyotuma ujumbe wa usaidizi au pendekezo?",
    },
    a: {
      kiny: "Mu gice cya 13, jya ku Bufasha n'Agasanduku k'Ibitekerezo, wandike ingingo n'ubutumwa. Ubona nomero y'ikibazo ikabitswe muri Supabase.",
      eng: "Open Screen 13, use the in-app Help Desk & Suggestion Box, and submit a subject and message. You receive a tracked support ticket reference saved to Supabase.",
      fre: "À l'écran 13, utilisez l'assistance intégrée et la boîte à suggestions. Un numéro de ticket suivi est enregistré dans Supabase.",
      kisw: "Fungua Skrini ya 13, tumia Usaidizi na Sanduku la Mapendekezo, na upate namba ya tiketi inayohifadhiwa kwenye Supabase.",
    },
  },
];
