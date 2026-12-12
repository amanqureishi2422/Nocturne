/**
 * NOCTURNE — Central Configuration
 * 
 * Project Name: NOCTURNE (Eternity)
 * Theme: Midnight Romance
 * 
 * This file centralizes configuration for:
 * 1. Future EmailJS tracking configuration (pending setup)
 * 2. Mood options and future Quran recitation video mappings
 * 3. Future audio collections (Songs, Voice Notes, Sleep-time recordings)
 * 
 * Safe by design: missing credentials or media will never break the website.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NocturneConfig = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return {
    // =========================================================================
    // 1. EMAILJS CONFIGURATION — PENDING CONFIGURATION
    // Fill these with your EmailJS credentials once your account is ready.
    // See README.md for step-by-step instructions.
    // =========================================================================
    emailjs: {
      publicKey: "",    // e.g. "AbCdEfGhIjKlMnOpQ"
      serviceId: "",    // e.g. "service_nocturne"
      templateId: "",   // e.g. "template_entry_event"
      // Rate limiting to avoid duplicate submissions (in milliseconds)
      debounceMs: 1500
    },

    // =========================================================================
    // 2. PROJECT METADATA 
    // =========================================================================
    project: {
      name: "NOCTURNE",
      tagline: "A Little Place of Peace",
      theme: "Midnight Romance",
      deviceStorageKey: "nocturne_device_id"
    },

    // =========================================================================
    // 2B. PWA SEPARATE-ORIGIN CONFIGURATION (OPTIONAL)
    // To isolate Chrome and installed PWA sessions completely, deploy a second
    // Vercel domain/subdomain (e.g. "https://nocturne-pwa.vercel.app") from the
    // same repo and paste its origin below. Leave "" for single-origin mode.
    // =========================================================================
    pwa: {
      dedicatedOrigin: "https://nocturne-himself-h-pn9u.vercel.app"
    },

    // =========================================================================
    // 3. MOOD SELECTION & FUTURE VIDEO CONFIGURATION
    // When video files and exact Surah/Ayat references are provided in the future,
    // they will be mapped here.
    // =========================================================================
    moods: {
      Anxious: {
        id: "Anxious",
        label: "Anxious",
        icon: "≈",
        feeling: "When everything feels a little too much.",
        hasVideo: false
      },
      Sad: {
        id: "Sad",
        label: "Feeling sad",
        icon: "☾",
        feeling: "For the moments that feel heavy.",
        hasVideo: false
      },
      Overthinking: {
        id: "Overthinking",
        label: "Overthinking",
        icon: "✳",
        feeling: "When your thoughts won't slow down.",
        hasVideo: false
      },
      Peace: {
        id: "Peace",
        label: "Need peace",
        icon: "☼",
        feeling: "When you just need a quiet moment.",
        hasVideo: false
      },
      Grateful: {
        id: "Grateful",
        label: "Feeling grateful",
        icon: "✧",
        feeling: "For a moment of thankfulness.",
        hasVideo: false
      },
      Confused: {
        id: "Confused",
        label: "Confused",
        icon: "?",
        feeling: "When nothing quite makes sense right now.",
        hasVideo: false
      },
      Frustrated: {
        id: "Frustrated",
        label: "Frustrated",
        icon: "↯",
        feeling: "When everything keeps getting on your nerves.",
        hasVideo: false
      },
      Loved: {
        id: "Loved",
        label: "Loved",
        icon: "♡",
        feeling: "For when you feel held and cared for.",
        hasVideo: false
      },
      Anger: {
        id: "Anger",
        label: "Anger",
        icon: "△",
        feeling: "When the fire inside needs to settle.",
        hasVideo: false
      },
      Patience: {
        id: "Patience",
        label: "Need patience",
        icon: "◎",
        feeling: "When waiting feels heavier than usual.",
        hasVideo: true,
        videoPath: "Quran videos/Patience.mp4",
        aspectRatio: "9/16",
        surah: "Surah Al-Baqarah",
        ayat: "Ayat 152 to 154"
      },
      Hopeless: {
        id: "Hopeless",
        label: "Feeling Hopeless",
        icon: "☁",
        feeling: "When it's hard to see the light ahead.",
        hasVideo: false
      },
      Helpless: {
        id: "Helpless",
        label: "Helpless",
        icon: "◇",
        feeling: "When things feel beyond your control.",
        hasVideo: false
      }
    },

    // =========================================================================
    // 4. FUTURE AUDIO COLLECTIONS (SONGS, VOICE NOTES, SLEEP)
    // Place future local audio files in: assets/audio/<fileName>
    // =========================================================================
    collections: {
      songs: {
        folder: "Songs/",
        items: [
          {
            id: "song-1",
            title: "Pal Pal Dil Ke Paas",
            artist: "My Songs · Collection 01",
            file: "Pal Pal Dil Ke Paas.mp3"
          },
          {
            id: "song-2",
            title: "Kinna Chir",
            artist: "My Songs · Collection 01",
            file: "Kinna Chir.mp3"
          },
          {
            id: "song-3",
            title: "Perfect",
            artist: "My Songs · Collection 01",
            file: "Perfect.mp3"
          }
        ]
      },
      voiceNotes: {
        folder: "assets/audio/",
        items: []
      },
      sleepNotes: {
        folder: "No Sleep/",
        items: [
          {
            id: "sleep-1",
            title: "By The Shore, Tonight",
            subtitle: "Late Night · Sleep Voice Note",
            file: "By The Shore, Tonight.mp3"
          }
        ]
      }
    },

    // =========================================================================
    // 5. INTIMATE URDU SHAYARI (SINGLE ENTRY)
    // Replace `text` with your chosen Urdu Shayari when ready.
    // =========================================================================
    shayari: {
      text: "",
      attribution: ""
    },

    // =========================================================================
    // 6. SUPPLICATIONS (DUAS)
    // Add new supplications here; list & detail view scale automatically.
    // =========================================================================
    supplications: {
      folder: "supplications/",
      items: [
        {
          id: "dua-world-hereafter",
          title: "For Good in This World & the Hereafter",
          reference: "Surah Al-Baqarah, 2:201",
          file: "World & Hereafter.png",
          translation: "Our Lord, grant us good in this world and good in the Hereafter, and protect us from the punishment of the Fire."
        },
        {
          id: "dua-distress-hardship",
          title: "In Distress & Hardship — Dua of Prophet Yunus",
          reference: "Surah Al-Anbiya, 21:87",
          file: "Distress and Hardship.png",
          translation: "There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers."
        },
        {
          id: "dua-distressed",
          title: "When You Feel Distressed",
          subtitle: "A supplication taught by the Prophet ﷺ",
          transliteration: "Ya Hayyu Ya Qayyum, bi rahmatika astaghith.",
          meaning: "O Ever-Living, O Sustainer, by Your mercy I seek help.",
          source: "Sunan Abi Dawud 5090."
        },
        {
          id: "dua-ease-task",
          title: "When You Need Ease in a Difficult Task",
          subtitle: "Dua of Musa (AS) — Quran 20:25–28",
          transliteration: "Rabbi 'shrah li sadri, wa yassir li amri, wahlul 'uqdatan min lisani, yafqahu qawli.",
          meaning: "My Lord, expand my chest, ease my task, untie the knot from my tongue, so that they may understand my speech.",
          source: "Quran, Surah Taha 20:25–28."
        },
        {
          id: "dua-wellbeing",
          title: "For Protection & Well-being",
          subtitle: "A supplication for well-being",
          transliteration: "Allahumma inni as'alukal-afiyah.",
          meaning: "O Allah, I ask You for well-being and safety.",
          source: "Sunan Abi Dawud 5074 — part of a longer supplication."
        },
        {
          id: "dua-debt-difficulty",
          title: "When You Are in Debt or Financial Difficulty",
          subtitle: "Seeking protection from debt",
          transliteration: "Allahumma inni a'udhu bika minal-hammi wal-hazan, wa a'udhu bika minal-'ajzi wal-kasal, wa a'udhu bika minal-jubni wal-bukhl, wa a'udhu bika min ghalabatid-dayni wa qahrir-rijal.",
          meaning: "O Allah, I seek refuge in You from worry and grief, helplessness and laziness, cowardice and miserliness, and from being overwhelmed by debt and overpowered by people.",
          source: "Sunan Abi Dawud 1555."
        },
        {
          id: "dua-healing",
          title: "When Someone Is Ill or in Pain",
          subtitle: "Prophetic supplication for healing",
          transliteration: "Allahumma Rabban-nas, adhhib al-ba's, ishfi Antash-Shafi, la shifa'a illa shifa'uk, shifa'an la yughadiru saqama.",
          meaning: "O Allah, Lord of mankind, remove the affliction and heal. You are the Healer. There is no healing except Your healing, a healing that leaves no illness behind.",
          source: "Sahih al-Bukhari 5743; Sahih Muslim 2191."
        },
        {
          id: "dua-forgiveness",
          title: "When You Want Allah to Forgive You",
          subtitle: "Dua for forgiveness",
          transliteration: "Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni.",
          meaning: "O Allah, You are Pardoning and You love to pardon, so pardon me.",
          source: "Jami' at-Tirmidhi 3513 — Hasan Sahih."
        },
        {
          id: "dua-angry",
          title: "When You Feel Angry",
          subtitle: "Seeking refuge from Shaytan",
          transliteration: "A'udhu billahi minash-shaytanir-rajim.",
          meaning: "I seek refuge in Allah from Satan, the accursed.",
          source: "Sahih al-Bukhari 3282.",
          note: "The Prophet ﷺ instructed that this be said when a man became angry."
        },
        {
          id: "dua-faith",
          title: "When You Fear for Your Faith",
          subtitle: "Dua of the believers — Quran 60:4",
          transliteration: "Rabbana alayka tawakkalna wa ilayka anabna wa ilaykal-masir.",
          meaning: "Our Lord, upon You we have relied, to You we have turned, and to You is the final return.",
          source: "Quran, Surah Al-Mumtahanah 60:4."
        },
        {
          id: "dua-day-of-judgment",
          title: "For the Day of Judgment",
          subtitle: "Dua for Allah's mercy on the Day of Judgment",
          transliteration: "Rabbana amanna faghfir lana warhamna wa anta khayrur-rahimin.",
          meaning: "Our Lord, we have believed, so forgive us and have mercy upon us, and You are the best of those who show mercy.",
          source: "Quran, Surah Al-Mu'minun 23:109."
        },
        {
          id: "dua-burden",
          title: "For Protection from Carrying More Than You Can Bear",
          subtitle: "Dua at the end of Surah Al-Baqarah",
          transliteration: "Rabbana wa la tuhammilna ma la taqata lana bih.",
          meaning: "Our Lord, do not burden us with that which we have no ability to bear.",
          source: "Quran, Surah Al-Baqarah 2:286."
        },
        {
          id: "dua-evil-within",
          title: "For Protection from Evil Within Yourself",
          transliteration: "Allahumma inni a'udhu bika min sharri nafsi.",
          meaning: "O Allah, I seek refuge in You from the evil within myself.",
          source: "Sunan Abi Dawud 5067."
        },
        {
          id: "dua-affairs",
          title: "When You Need Allah to Take Care of Your Affairs",
          transliteration: "Allahumma rahmataka arju, fala takilni ila nafsi tarfata ayn.",
          meaning: "O Allah, I hope for Your mercy. Do not leave me to myself even for the blink of an eye.",
          source: "Sunan Abi Dawud 5090."
        },
        {
          id: "dua-rely-allah",
          title: "When You Have No One but Allah to Rely Upon",
          transliteration: "Hasbiyallahu la ilaha illa Huwa.",
          meaning: "Allah is sufficient for me. There is no deity except Him.",
          source: "Quran, Surah At-Tawbah 9:129 (portion of the verse)."
        },
        {
          id: "dua-accept-deeds",
          title: "When You Want Allah to Accept Your Deeds",
          transliteration: "Rabbana taqabbal minna innaka Antas-Sami'ul-Alim.",
          meaning: "Our Lord, accept from us. Indeed, You are the All-Hearing, All-Knowing.",
          source: "Quran, Surah Al-Baqarah 2:127."
        },
        {
          id: "dua-shaytan-influence",
          title: "When You Fear Shaytan's Influence",
          transliteration: "Rabbi a'udhu bika min hamazatish-shayatin.",
          meaning: "My Lord, I seek refuge in You from the whisperings and incitements of the devils.",
          source: "Quran, Surah Al-Mu'minun 23:97."
        },
        {
          id: "dua-forgiveness-mercy",
          title: "For Allah's Forgiveness & Mercy",
          transliteration: "Rabbana ighfir lana warhamna.",
          meaning: "Our Lord, forgive us and have mercy upon us.",
          source: "Quran, Surah Al-Baqarah 2:286."
        },
        {
          id: "dua-children-generations",
          title: "For Your Children & Future Generations",
          transliteration: "Rabbi ij'alni wa dhurriyyati muqimas-salah.",
          meaning: "My Lord, make me and my descendants among those who establish prayer.",
          source: "Quran, Surah Ibrahim 14:40."
        },
        {
          id: "dua-forgiveness-everyone",
          title: "For Forgiveness for Everyone",
          transliteration: "Rabbana ighfir li wa liwalidayya wa lil-mu'minin.",
          meaning: "Our Lord, forgive me, my parents and the believers.",
          source: "Quran, Surah Ibrahim 14:41."
        },
        {
          id: "dua-leaving-home",
          title: "When Leaving Your Home",
          subtitle: "Dua for leaving home",
          transliteration: "Bismillah, tawakkaltu alallah, la hawla wa la quwwata illa billah.",
          meaning: "In the name of Allah, I place my trust in Allah. There is no power nor strength except through Allah.",
          source: "Sunan Abi Dawud 5095; Jami' at-Tirmidhi 3426."
        },
        {
          id: "dua-good-character",
          title: "When You Want Good Character",
          subtitle: "Dua for beautiful character",
          transliteration: "Allahumma ihdini li-ahsanil-akhlaq.",
          meaning: "O Allah, guide me to the best of character.",
          source: "Sahih Muslim 771."
        },
        {
          id: "dua-clean-heart",
          title: "When You Want to Be Free From Envy & Resentment",
          subtitle: "Dua for a clean heart",
          transliteration: "Wa la taj'al fi qulubina ghilla.",
          meaning: "And do not place resentment in our hearts.",
          source: "Quran, Surah Al-Hashr 59:10."
        }
      ]
    },

    // =========================================================================
    // 7. BONUS DHIKR (DIGITAL TASBEEH)
    // Add new dhikr entries here; list & independent counters scale automatically.
    // =========================================================================
    bonusDhikr: [
      {
        id: "astagh",
        phrase: "Astaghfirullah",
        meaning: '"I seek forgiveness from Allah." A sincere acknowledgement of our shortcomings and a return to His mercy. The Prophet (peace be upon him) said: "By Allah, I seek forgiveness and repent to Him more than seventy times a day." — Bukhari 6307. Saying it with presence is what counts.'
      },
      {
        id: "subhan",
        phrase: "SubhanAllah",
        meaning: '"Glory be to Allah." An expression of wonder — acknowledging that Allah is free from all imperfection. Allah says: "Exalt the name of your Lord, the Most High." (Qur\'an 87:1). The Prophet (peace be upon him) said two phrases are beloved to Allah and light on the tongue: SubhanAllahi wa bihamdihi, SubhanAllahil-\'Azeem. — Bukhari 6682.'
      },
      {
        id: "dhikr-tahlil",
        phrase: "La ilaha illAllahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa Huwa ala kulli shay'in Qadir",
        meaning: "There is no deity worthy of worship except Allah alone, without partner. To Him belongs the dominion and all praise, and He is over all things capable.",
        virtue: "Virtue: Reciting it 100 times in a day brings the reward of freeing 10 slaves, 100 good deeds are recorded, 100 sins are erased, and protection from Shaytan until evening.",
        source: "Source: Sahih al-Bukhari 3293, Sahih Muslim 2691"
      },
      {
        id: "dhikr-subhan-bihamdihi",
        phrase: "SubhanAllahi wa bihamdihi",
        meaning: "Glory be to Allah and praise be to Him.",
        virtue: "Virtue: Reciting this 100 times in a day is associated with forgiveness of sins, even if they are as abundant as the foam of the sea.",
        source: "Source: Sahih al-Bukhari 6405, Sahih Muslim 2691"
      },
      {
        id: "dhikr-two-phrases",
        phrase: "SubhanAllahi wa bihamdihi, SubhanAllahil-Azim",
        meaning: "Glory be to Allah and praise be to Him; Glory be to Allah, the Magnificent.",
        virtue: "Virtue: Two words that are light on the tongue, heavy on the scale and beloved to the Most Merciful.",
        source: "Source: Sahih al-Bukhari 6406, Sahih Muslim 2694"
      },
      {
        id: "dhikr-hawqalah",
        phrase: "La hawla wa la quwwata illa billah",
        meaning: "There is no power and no strength except through Allah.",
        virtue: "Virtue: Described by the Prophet ﷺ as a treasure from the treasures of Paradise.",
        source: "Source: Sahih al-Bukhari 6384, Sahih Muslim 2704"
      },
      {
        id: "dhikr-alhamdulillah",
        phrase: "Alhamdulillah",
        meaning: "All praise belongs to Allah.",
        virtue: "Virtue: Praise of Allah fills the scale.",
        source: "Source: Sahih Muslim 223"
      },
      {
        id: "dhikr-astaghfirullah-short",
        phrase: "Astaghfirullah",
        meaning: "My Lord, forgive me.",
        virtue: "Basis: A Quranic supplication in meaning; a very short invocation of forgiveness."
      },
      {
        id: "dhikr-hasbunallah",
        phrase: "Hasbunallahu wa ni'mal wakeel",
        meaning: "Allah is sufficient for us, and He is the best disposer of affairs.",
        source: "Source: Quran 3:173"
      },
      {
        id: "dhikr-rabbana-hamd",
        phrase: "Rabbana lakal-hamd",
        meaning: "Our Lord, to You belongs all praise.",
        source: "Source: Sahih al-Bukhari 796, Sahih Muslim 411 (in the prayer)."
      }
    ],

    // =========================================================================
    // 8. HARF-E-DIL (حرفِ دل) — URDU POETRY & SHAYARI
    // Add poetry entries here: { id, title, poet (optional), lines }
    // =========================================================================
    harfEDil: {
      items: [
        {
          id: "qarar-e-dil",
          title: "Qarar e dil",
          lines: [
            "Meri har dua ka roshan armaan hai aap,",
            "Meri beqarar rooh ka itminaan hai aap.",
            "Mere lafzon ko milti hai adab ki zubaan,",
            "Mere ishq ki sabse haseen pehchaan hai aap.",
            "Na chaand ki khwahish hai, na falak ki justuju,",
            "Mere chhote se jahaan ka aasman hai aap.",
            "Mai ishq ko sirf paana hi mohabbat nhi samajhta,",
            "Meri nazron me uska sabse haseen maqam hai aap.",
            "Meri khamoshiyo ko bhi samajh lene ka hunar,",
            "Mere be-lafz ehsaason ka tarjuman hai aap.",
            "Aapki izzat meri chahat se kabhi kam na hogi,",
            "Mere har khwaab ki pehli shart aur imaan hai aap."
          ].join("\n")
        },
        {
          id: "husn-e-bayaan",
          title: "Husn-e-Bayaan",
          lines: [
            "Aapko dekh ke chehre pe nikhaar aata hai,",
            "Jaise veeraan gulistaan me bahaar aata hai.",
            "Aapki saadgi ka kuch aisa asar hai,",
            "Husn ko bhi aap par aitbaar aata hai.",
            "Aap haste hai toh dil ko sukoon milta hai,",
            "Jaise bechain samandar ko qaraar aata hai.",
            "Aapki guftagu mein ajab si mithaas hai,",
            "Har lafz dil mein banke khumaar aata hai.",
            "Aapka zikr bhi aaye toh karam lagta hai,",
            "Jaise labon pe koi zikr-e-dua baar-baar aati hai.",
            "Aapko chaahna bas chaahna nhi janaab,",
            "Yeh woh jazba hai jismein adab beshumaar aata hai."
          ].join("\n")
        },
        {
          id: "shokhi-e-ada",
          title: "Shokhi-e-Ada",
          lines: [
            "Aapki shararat me ek dilkashi si rehti hai, Sanjeeda si mehfil bhi hasi se bhari rehti hai.",
            "Aap baat baat par yun muskura diya na kare,",
            "Fir der tak fiza me wahi roshni rehti hai.",
            "Aapke nakhre bhi kya khoob ghazab dhaate hai, Har ek ada me ek nayi dilkashi rehti hai.",
            "Aapki shararat mein bhi ek saleeqa sa hai, Jaise har ada ko Khuda ne sanwaara hua hai.",
            "Na takalluf ki zaroorat, na alfaaz ka hunar, Aap saamne hon toh har baat haseen rehti hai.",
            "Aapko dekh kar ek raaz samajh aata hai, Khushi sirf ek ehsaas nhi, ek shakhs bhi hoti hai"
          ].join("\n")
        },
        {
          id: "sab-kuch-unka",
          title: "Sab Kuch Unka",
          lines: [
            "Meri taqdeer ke har panne pe naam unka ,",
            "Mere har khwaab ki manzil, har mukaam unka,",
            "Mai joh likhta hu, usme bhi paighaam unka ,",
            "Meri ghazlon ke har ek sher me inaam unka.",
            "Zamaane bhar ki nazar me mera joh bhi anjaam ho,",
            "Mere hisse ka har ek khoobsurat anjaam unka.",
            "Joh kuch mera h sabh kuchhhh,unkaaaaaaa.",
            "Unse zyada kasam se humko koi khaas hi nhi h,khyaal h badaa unkaaaaaaaa.",
            "Na daulat ka nasha hai, na shohrat ka khumaar hai,",
            "Mujhe toh bas unke hone ka aitbaar hai.",
            "Hazaaron chehre milenge is duniya ke bazaar me,",
            "Magar ek hi naam basa hai mere dil-o-qaraar me.",
            "Koi poochhe mujhse ke itni khaas kyu haiwoh,",
            "Mai kahu, sawaal hi galat hai — meri har baat hai woh."
          ].join("\n")
        },
        {
          id: "la-jawaab",
          title: "La-Jawaab",
          lines: [
            "Aapki apni ek pehchaan hai, koi aam pehchaan nhi,",
            "Aapka apna raasta hai, koi aam raasta nhi.",
            "Aap baat karti hai toh lehja badal jaata hai,",
            "Sakht se sakht mauzu bhi aasaan nazar aata hai.",
            "Aapki soch me ek khoobsurat si gehraai hai,",
            "Aapki baato me aksar ek nayi samajh aayi hai.",
            "Main apni pasand ke paimaane banata raha,",
            "Aapko dekha toh har paimaana badalta raha.",
            "Aapki saadgi me bhi ek alag hi baat hai,",
            "Na koi banaawat, na dikhawa — bas apna andaaz hai.",
            "Kuch log apni pehchaan ke liye naam dhoondte hai,",
            "Aapka zikr ho toh naam ki zaroorat hi nhi.",
            "Koi poochhe ki aap me aakhir khaas kya hai,",
            "Mai kahu,aapko samajhna aasaan hota,toh aap la-jawaab kyun hote?"
          ].join("\n")
        }
      ]
    }
  };
});
