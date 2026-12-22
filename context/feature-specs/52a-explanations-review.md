# 52a: explanations to review (EN / FR)

The play-mode texts of the 8 templates, rewritten in a teacher's voice (spec 52a, decision R5): every hop's explanation and every component's role. They are already in `messages/en.json` and `messages/fr.json` (`scenarios.*`), not committed: read them here, ask for changes, then they are committed with 52a.

Rules followed: one idea per sentence; a technical term is kept and explained where it appears; say why, not only what; at most about 40 words (under 15 seconds aloud). French: "vous", non-breaking spaces before ? ! : ; and inside « ».

### urlShortener · roles

| # | English | Français |
| --- | --- | --- |
| browser | The visitor's web browser. People paste long links here and click short ones. It talks only to the load balancer, over HTTPS (encrypted HTTP). | Le navigateur du visiteur. On y colle des liens longs et on y clique sur des liens courts. Il ne parle qu'au répartiteur de charge, en HTTPS (du HTTP chiffré). |
| loadBalancer | The front door of the system. A load balancer shares incoming requests between servers. Here it sends new links to the shorten API and clicks to the redirect API, and skips any server that stops responding. | La porte d'entrée du système. Un répartiteur de charge partage les requêtes entre plusieurs serveurs. Ici, il envoie les nouveaux liens à l'API de création et les clics à l'API de redirection, et évite tout serveur qui ne répond plus. |
| shortenApi | Creates short links. It takes a fresh code, saves the pair code → long URL, and returns the short link. Only about 1 request in 100 is a creation. | Crée les liens courts. Elle prend un code neuf, enregistre la paire code → URL longue et renvoie le lien court. Seule environ 1 requête sur 100 est une création. |
| redirectApi | Answers clicks. It looks up the long URL and tells the browser to go there (a 302 redirect). Clicks are 99% of the traffic, so it runs on its own servers and grows on its own. | Répond aux clics. Elle retrouve l'URL longue et dit au navigateur d'y aller (une redirection 302). Les clics font 99 % du trafic : elle a donc ses propres serveurs et grandit seule. |
| idGenerator | Gives out unique numbers in blocks of 1,000. Each shorten server turns its numbers into codes, so two servers can never make the same code, and nobody has to be asked for each link. | Distribue des numéros uniques par blocs de 1 000. Chaque serveur de création transforme ses numéros en codes : deux serveurs ne peuvent jamais fabriquer le même code, et personne n'a besoin d'être consulté à chaque lien. |
| urlCache | A cache is a fast memory that keeps answers we already know. Popular codes live here, so about 95% of clicks are answered in about 1 ms, without touching the database. | Un cache est une mémoire rapide qui garde les réponses déjà connues. Les codes populaires y vivent : environ 95 % des clics sont servis en 1 ms environ, sans toucher à la base de données. |
| urlStore | The database that holds every code → URL pair, billions of them. It is the source of truth: if the cache forgets something, the answer is still here. | La base de données qui garde toutes les paires code → URL, des milliards. C'est la source de vérité : si le cache oublie quelque chose, la réponse est toujours ici. |
| clickEvents | A log where clicks are written down as events. The redirect API drops each click here and answers right away, without waiting for the statistics. | Un journal où les clics sont notés sous forme d'événements. L'API de redirection y dépose chaque clic et répond aussitôt, sans attendre les statistiques. |
| analytics | Stores clicks in large batches and counts them, so link owners can see clicks by day, country or device. | Range les clics par gros lots et les compte, pour que les propriétaires de liens voient leurs clics par jour, par pays ou par appareil. |

### urlShortener · Bob shortens a link

| # | English | Français |
| --- | --- | --- |
| 1 | Bob pastes his long link and presses Shorten. His browser sends a POST request: in HTTP, POST means "create something". | Bob colle son lien long et appuie sur Raccourcir. Son navigateur envoie une requête POST : en HTTP, POST veut dire « créer quelque chose ». |
| 2 | The load balancer reads the request. POST /api/links asks to create a link, so it goes to the shorten API. Clicks will go elsewhere. | Le répartiteur de charge lit la requête. POST /api/links demande de créer un lien : elle part vers l'API de création. Les clics iront ailleurs. |
| 3 | This server has used all its numbers, so it asks for the next block of 1,000. This happens once every 1,000 links, not for each one. | Ce serveur a utilisé tous ses numéros : il demande le bloc suivant de 1 000. Cela arrive une fois tous les 1 000 liens, pas à chaque lien. |
| 4 | The server gets numbers 125,000 to 125,999, and no other server ever will. Codes made from them can never clash. | Le serveur reçoit les numéros 125 000 à 125 999, et aucun autre serveur ne les aura. Les codes qui en sortent ne peuvent jamais se répéter. |
| 5 | The next number, written in base 62 (digits plus upper- and lowercase letters), becomes the 7-character code. The pair code → URL is saved for good. | Le numéro suivant, écrit en base 62 (chiffres et lettres minuscules et majuscules), devient le code de 7 caractères. La paire code → URL est enregistrée pour de bon. |
| 6 | The database confirms the write. From now on, the link exists even if a server restarts. | La base de données confirme l'écriture. Désormais, le lien existe même si un serveur redémarre. |
| 7 | The API answers 201 Created, the HTTP code for "made it", with the short link inside. | L'API répond 201 Created, le code HTTP pour « c'est créé », avec le lien court dedans. |
| 8 | Bob copies his short link. Notice the cache was not touched: it will learn this link on its first click. | Bob copie son lien court. Remarquez que le cache n'a pas été touché : il apprendra ce lien au premier clic. |

### urlShortener · Bob opens his link

| # | English | Français |
| --- | --- | --- |
| 1 | Later, Bob opens his short link. His browser sends one GET request, the HTTP way to say "give me this". | Plus tard, Bob ouvre son lien court. Son navigateur envoie une requête GET, la façon HTTP de dire « donne-moi ça ». |
| 2 | A path with just a code is a click. The load balancer picks a redirect server that is up and passes the request on. | Un chemin avec un simple code, c'est un clic. Le répartiteur de charge choisit un serveur de redirection disponible et lui passe la requête. |
| 3 | The redirect API asks the cache first. Memory answers about 10 times faster than the database, and most clicks are on popular links. | L'API de redirection demande d'abord au cache. La mémoire répond environ 10 fois plus vite que la base de données, et la plupart des clics portent sur des liens populaires. |
| 4 | A hit: the cache knew the code and returns the long URL in 1 ms. On a miss, the API would read the database, then teach the cache for next time. | Gagné : le cache connaissait le code et renvoie l'URL longue en 1 ms. Sinon, l'API lirait la base de données, puis l'apprendrait au cache pour la prochaine fois. |
| 5 | The API notes the click in the log and moves on without waiting. Counting clicks must never slow down a redirect. | L'API note le clic dans le journal et continue sans attendre. Compter les clics ne doit jamais ralentir une redirection. |
| 6 | The answer is not a page but a 302 redirect: a short reply whose Location header says where the browser should go. | La réponse n'est pas une page mais une redirection 302 : une réponse courte dont l'en-tête Location dit où le navigateur doit aller. |
| 7 | Bob's browser follows the Location header and opens the shop. All of this took about 5 ms on our side. | Le navigateur de Bob suit l'en-tête Location et ouvre la boutique. Tout cela a pris environ 5 ms de notre côté. |
| 8 | A few seconds later, the clicks are loaded in one batch. Writing thousands of clicks at once costs far less than one write per click. | Quelques secondes plus tard, les clics sont chargés en un seul lot. Écrire des milliers de clics d'un coup coûte bien moins qu'une écriture par clic. |

### realtimeChat · roles

| # | English | Français |
| --- | --- | --- |
| mobileApp | The phone app. While it is open, it keeps one WebSocket: a connection that stays open, so messages travel both ways instantly. | L'application mobile. Tant qu'elle est ouverte, elle garde une WebSocket : une connexion qui reste ouverte, pour que les messages circulent instantanément dans les deux sens. |
| webApp | The chat in a web browser. It uses the same WebSocket connection as the phone app. | Le chat dans un navigateur web. Il utilise la même connexion WebSocket que l'application mobile. |
| loadBalancer | Shares new connections between the gateways. Then it keeps each connection on the same gateway for as long as it lasts. | Partage les nouvelles connexions entre les passerelles. Ensuite, il garde chaque connexion sur la même passerelle tant qu'elle dure. |
| gateway | Holds hundreds of thousands of open connections. It knows who is connected to it, and nothing else: it stores no messages. | Tient des centaines de milliers de connexions ouvertes. Elle sait qui est connecté chez elle, rien de plus : elle ne stocke aucun message. |
| presence | Turns heartbeats, small "I'm still here" signals, into "online" and "last seen" for everyone's contact list. | Transforme les battements de cœur, de petits signaux « je suis toujours là », en « en ligne » et « vu à » dans la liste de contacts de chacun. |
| presenceStore | Online flags that delete themselves after 30 seconds without a heartbeat. If a phone crashes, its owner goes offline on their own. | Des marqueurs « en ligne » qui s'effacent seuls après 30 secondes sans battement de cœur. Si un téléphone plante, son propriétaire passe hors ligne tout seul. |
| messageService | Checks each message, saves it, then hands it to the room so it reaches every member. | Vérifie chaque message, l'enregistre, puis le confie au salon pour qu'il atteigne chaque membre. |
| messageStore | Every message, sorted by conversation and time. Loading the last 50 messages of a chat is one quick read. | Tous les messages, rangés par conversation et par date. Charger les 50 derniers messages d'une discussion, c'est une seule lecture rapide. |
| roomEvents | Copies each message to every gateway that holds a member of the room. This is called fan-out. | Copie chaque message vers toutes les passerelles qui tiennent un membre du salon. On appelle cela la diffusion (fan-out). |
| pushWorker | Finds members who have no open connection and asks for a push notification for them. | Repère les membres qui n'ont pas de connexion ouverte et demande une notification push pour eux. |
| pushProvider | Apple's and Google's notification services. They are the only way to wake up a phone that is asleep. | Les services de notification d'Apple et de Google. C'est le seul moyen de réveiller un téléphone en veille. |

### realtimeChat · Tom comes online

| # | English | Français |
| --- | --- | --- |
| 1 | Tom opens the app. It sends a normal HTTPS request that asks to become a WebSocket, a connection that stays open. | Tom ouvre l'application. Elle envoie une requête HTTPS normale qui demande à devenir une WebSocket, une connexion qui reste ouverte. |
| 2 | A gateway accepts with 101 Switching Protocols. From now on, everything on this connection goes to this same gateway. | Une passerelle accepte avec 101 Switching Protocols. Désormais, tout ce qui passe sur cette connexion arrive à cette même passerelle. |
| 3 | Every 10 seconds, the gateway sends a heartbeat: a tiny message that says Tom is still there. | Toutes les 10 secondes, la passerelle envoie un battement de cœur : un tout petit message qui dit que Tom est toujours là. |
| 4 | Tom's online flag lives 30 seconds. If no heartbeat renews it, it disappears and Tom shows as offline, with no one cleaning up. | Le marqueur « en ligne » de Tom vit 30 secondes. Si aucun battement ne le renouvelle, il disparaît et Tom apparaît hors ligne, sans que personne ne fasse le ménage. |

### realtimeChat · Tom writes to his group

| # | English | Français |
| --- | --- | --- |
| 1 | Tom writes in the "Weekend" group. The message travels on the WebSocket he already has open: no new request is needed. | Tom écrit dans le groupe « Week-end ». Le message passe par la WebSocket déjà ouverte : pas besoin de nouvelle requête. |
| 2 | The load balancer sends it to the gateway that holds Tom's connection. A connection always stays with its gateway. | Le répartiteur de charge l'envoie à la passerelle qui tient la connexion de Tom. Une connexion reste toujours sur sa passerelle. |
| 3 | The gateway keeps nothing. It passes the message to the message service, whose job is to save and deliver it. | La passerelle ne garde rien. Elle passe le message au service de messages, dont le travail est de l'enregistrer et de le distribuer. |
| 4 | The message is saved before anything else. Even if delivery fails later, it is not lost and can be loaded again. | Le message est enregistré avant tout. Même si la livraison échoue ensuite, il n'est pas perdu et pourra être rechargé. |
| 5 | Then it is published to the room. The service does not need to know where the members are connected. | Puis il est publié dans le salon. Le service n'a pas besoin de savoir où les membres sont connectés. |
| 6 | An acknowledgement (ack) goes back to Tom. His app now shows the message as sent. | Un accusé de réception (ack) revient vers Tom. Son application affiche maintenant le message comme envoyé. |
| 7 | Every gateway that holds a member of "Weekend" receives a copy, including Léa's gateway. | Chaque passerelle qui tient un membre de « Week-end » en reçoit une copie, y compris celle de Léa. |
| 8 | Léa's gateway pushes the message down her open connection. The server talks first: Léa did not ask for anything. | La passerelle de Léa pousse le message dans sa connexion ouverte. C'est le serveur qui parle en premier : Léa n'a rien demandé. |
| 9 | Léa sees the message in her browser about 100 ms after Tom pressed Send. | Léa voit le message dans son navigateur environ 100 ms après que Tom a appuyé sur Envoyer. |
| 10 | Max has no open connection right now. The push worker takes care of members like him. | Max n'a pas de connexion ouverte en ce moment. Le service de push s'occupe des membres comme lui. |
| 11 | A push notification wakes Max's phone. When he opens the app, it loads the latest messages from the store. | Une notification push réveille le téléphone de Max. Quand il ouvre l'application, elle charge les derniers messages depuis le stockage. |

### checkout · roles

| # | English | Français |
| --- | --- | --- |
| storefront | The shop's website. It sends each order with an idempotency key, a unique tag that makes a double click harmless. | Le site de la boutique. Il envoie chaque commande avec une clé d'idempotence, une étiquette unique qui rend un double clic sans danger. |
| identity | Checks whether a session token, the proof that someone is logged in, is valid, and says whose it is. | Vérifie si un jeton de session, la preuve que quelqu'un est connecté, est valide, et dit à qui il appartient. |
| gateway | The front door of the back end. It checks who is calling, then routes the call to the right service. | La porte d'entrée du back-end. Elle vérifie qui appelle, puis envoie l'appel au bon service. |
| orderService | Owns the order and runs the saga: a series of steps (hold stock, take payment) that are all confirmed, or all undone. | Possède la commande et pilote la saga : une suite d'étapes (réserver le stock, encaisser) qui sont toutes confirmées, ou toutes annulées. |
| orderDb | Orders and their status: PENDING while the steps run, then CONFIRMED or CANCELLED. | Les commandes et leur statut : PENDING pendant les étapes, puis CONFIRMED ou CANCELLED. |
| sagaCommands | A queue of commands. Each service picks its work when it is ready, and nothing is lost if one of them is down for a moment. | Une file de commandes. Chaque service prend son travail quand il est prêt, et rien n'est perdu si l'un d'eux tombe un instant. |
| orderEvents | Where services announce what they have done, so the order service knows when to move the saga forward. | L'endroit où les services annoncent ce qu'ils ont fait, pour que le service de commandes sache quand faire avancer la saga. |
| paymentService | The only service that talks to Stripe. Money, retries and refunds all live in one place. | Le seul service qui parle à Stripe. L'argent, les nouvelles tentatives et les remboursements sont au même endroit. |
| inventoryService | Holds items for an order, so two customers can never both buy the last mug. | Réserve les articles d'une commande, pour que deux clients ne puissent jamais acheter tous les deux la dernière tasse. |
| inventoryDb | Stock for each product, in two numbers: how many are available, and how many are held for orders. | Le stock de chaque produit, en deux nombres : combien sont disponibles, et combien sont réservés pour des commandes. |
| stripe | The payment provider that charges the card. It is outside our network and takes about 300 ms, so the customer never waits for it. | Le prestataire de paiement qui débite la carte. Il est hors de notre réseau et met environ 300 ms : le client ne l'attend donc jamais. |

### checkout · Sam buys two mugs

| # | English | Français |
| --- | --- | --- |
| 1 | Sam clicks Pay. The request carries an idempotency key: if Sam clicks twice, the second click gets the same order back, not a new one. | Sam clique sur Payer. La requête porte une clé d'idempotence : si Sam clique deux fois, le second clic récupère la même commande, pas une nouvelle. |
| 2 | Before anything else, the gateway asks the identity service: is this session token valid, and whose is it? | Avant tout, la passerelle demande au service d'identité : ce jeton de session est-il valide, et à qui appartient-il ? |
| 3 | The token is valid and belongs to Sam (user_42). The gateway now knows who is buying. | Le jeton est valide et appartient à Sam (user_42). La passerelle sait maintenant qui achète. |
| 4 | The gateway passes the order to the order service, with Sam's ID attached. | La passerelle transmet la commande au service de commandes, avec l'identifiant de Sam. |
| 5 | Order 1042 is saved as PENDING. It exists, but nothing is promised yet: no stock held, no money taken. | La commande 1042 est enregistrée en PENDING. Elle existe, mais rien n'est promis : pas de stock réservé, pas d'argent encaissé. |
| 6 | Two commands go into the queue: hold the stock and charge the card. The order service does not wait for them to finish. | Deux commandes partent dans la file : réserver le stock et débiter la carte. Le service de commandes n'attend pas qu'elles soient finies. |
| 7 | It answers 202 Accepted. In HTTP, 202 means "I have your request, and I'm still working on it". | Il répond 202 Accepted. En HTTP, 202 veut dire « j'ai bien votre demande, je travaille encore dessus ». |
| 8 | About 80 ms after his click, Sam sees "Confirming your order…". The slow work goes on in the background. | Environ 80 ms après son clic, Sam voit « Confirmation de votre commande… ». Le travail lent continue en arrière-plan. |
| 9 | The inventory service takes its command from the queue, at its own pace. | Le service de stock prend sa commande dans la file, à son rythme. |
| 10 | One single database statement checks the stock and holds 2 mugs. Because it is one step, two buyers can never grab the same last mugs. | Une seule instruction en base vérifie le stock et réserve 2 tasses. Comme c'est une seule étape, deux acheteurs ne peuvent jamais prendre les mêmes dernières tasses. |
| 11 | Inventory announces "stock reserved" for order 1042, so the order service knows this step is done. | Le stock annonce « stock réservé » pour la commande 1042 : le service de commandes sait que cette étape est faite. |
| 12 | The payment service takes its own command from the queue. | Le service de paiement prend à son tour sa commande dans la file. |
| 13 | Stripe charges 24 €. The call has its own idempotency key: if it is sent again after a timeout, Sam is not charged twice. | Stripe débite 24 €. L'appel a sa propre clé d'idempotence : s'il est renvoyé après un délai dépassé, Sam n'est pas débité deux fois. |
| 14 | Payment announces "payment succeeded" for order 1042. | Le paiement annonce « paiement réussi » pour la commande 1042. |
| 15 | Both steps are done, so order 1042 becomes CONFIRMED and Sam gets his email. If one step had failed, the other would have been undone. | Les deux étapes sont faites : la commande 1042 passe en CONFIRMED et Sam reçoit son e-mail. Si une étape avait échoué, l'autre aurait été annulée. |

### newsFeed · roles

| # | English | Français |
| --- | --- | --- |
| mobileApp | The app where people post photos and scroll their feed. People read about 100 times more often than they post. | L'application où l'on publie des photos et fait défiler son fil. On lit environ 100 fois plus souvent qu'on ne publie. |
| gateway | Sends writes (new posts) to the post service, and reads (opening the feed) to the feed service. | Envoie les écritures (nouveaux posts) au service de posts, et les lectures (ouvrir le fil) au service de fil. |
| postService | Saves a new post and announces it. It never edits anyone's feed itself. | Enregistre un nouveau post et l'annonce. Il ne modifie jamais lui-même le fil de quelqu'un. |
| postStore | Every post ever written, found by its ID. | Tous les posts jamais écrits, retrouvés par leur identifiant. |
| newPosts | A queue of new posts. The post service answers right away, and the slow work of filling feeds happens in the background. | Une file de nouveaux posts. Le service de posts répond tout de suite, et le travail lent de remplir les fils se fait en arrière-plan. |
| fanoutWorkers | Copy each new post's ID into the timeline of every follower. This is fan-out on write: more work when posting, so reading is cheap. | Copient l'identifiant de chaque nouveau post dans la timeline de chaque abonné. C'est la diffusion à l'écriture : plus de travail en publiant, pour que lire coûte peu. |
| socialGraph | Who follows whom. | Qui suit qui. |
| feedService | Builds a feed from the timeline already prepared, plus the latest posts of the few celebrities you follow. | Construit un fil à partir de la timeline déjà préparée, plus les derniers posts des quelques célébrités que vous suivez. |
| timelineCache | One list per user with the IDs of their 800 latest feed posts, kept in memory. Opening a feed is one read. | Une liste par utilisateur avec les identifiants de ses 800 derniers posts du fil, gardée en mémoire. Ouvrir son fil, c'est une seule lecture. |
| postCache | The posts themselves, kept in memory, so the 50 posts of a feed load in one round trip. | Les posts eux-mêmes, gardés en mémoire, pour que les 50 posts d'un fil se chargent en un seul aller-retour. |

### newsFeed · Nina posts a photo

| # | English | Français |
| --- | --- | --- |
| 1 | Nina shares a photo of a sunset. Her app sends a POST request to create a new post. | Nina partage une photo de coucher de soleil. Son application envoie une requête POST pour créer un post. |
| 2 | Creating a post is a write, so the gateway sends it to the post service. | Créer un post est une écriture : la passerelle l'envoie au service de posts. |
| 3 | The post is saved in the post store with ID 9001. It is now safe, whatever happens next. | Le post est enregistré dans le stockage avec l'identifiant 9001. Il est maintenant en sécurité, quoi qu'il arrive. |
| 4 | The service announces "post created" in a queue. It does not wait for anyone's feed to be updated. | Le service annonce « post créé » dans une file. Il n'attend pas que le fil de qui que ce soit soit mis à jour. |
| 5 | The post service answers 201 Created straight away. | Le service de posts répond 201 Created tout de suite. |
| 6 | Nina sees her post about 40 ms after tapping Share. | Nina voit son post environ 40 ms après avoir appuyé sur Partager. |
| 7 | Meanwhile, in the background, a fan-out worker picks up the event. | Pendant ce temps, en arrière-plan, un worker de diffusion prend l'événement. |
| 8 | The worker asks the social graph: who follows Nina? | Le worker demande au graphe social : qui suit Nina ? |
| 9 | 320 people. For a celebrity with millions of followers, this copy would be skipped: their posts are added when a feed is read. | 320 personnes. Pour une célébrité suivie par des millions de gens, on sauterait cette copie : ses posts sont ajoutés au moment de lire le fil. |
| 10 | The ID 9001 is put at the top of 320 timelines. Each follower's next feed is already prepared. | L'identifiant 9001 est placé en haut de 320 timelines. Le prochain fil de chaque abonné est déjà prêt. |

### newsFeed · Nina opens her feed

| # | English | Français |
| --- | --- | --- |
| 1 | Nina opens the app. It asks for her 50 latest feed posts. | Nina ouvre l'application. Elle demande les 50 derniers posts de son fil. |
| 2 | Reading the feed is a read, so the gateway sends it to the feed service. | Lire le fil est une lecture : la passerelle l'envoie au service de fil. |
| 3 | Her timeline was prepared in advance. Instead of searching the posts of everyone she follows, the service reads one ready list. | Sa timeline a été préparée à l'avance. Au lieu de chercher les posts de tous ceux qu'elle suit, le service lit une seule liste toute prête. |
| 4 | Back come 50 post IDs, newest first, in about 5 ms. | Reviennent 50 identifiants de posts, du plus récent au plus ancien, en 5 ms environ. |
| 5 | The service fetches all 50 posts in one round trip, plus the recent posts of the celebrities she follows. | Le service récupère les 50 posts en un seul aller-retour, plus les posts récents des célébrités qu'elle suit. |
| 6 | Every post comes back from memory, with its text, photo address and likes. | Chaque post revient de la mémoire, avec son texte, l'adresse de la photo et ses likes. |
| 7 | The feed service puts it all together: the feed is ready. | Le service de fil assemble le tout : le fil est prêt. |
| 8 | About 50 ms after opening the app, Nina can scroll her feed. | Environ 50 ms après avoir ouvert l'application, Nina peut faire défiler son fil. |

### videoStreaming · roles

| # | English | Français |
| --- | --- | --- |
| creatorStudio | Where creators upload videos. The file goes straight to storage, never through our API servers. | L'endroit où les créateurs envoient leurs vidéos. Le fichier va directement dans le stockage, jamais par nos serveurs d'API. |
| uploadApi | Creates the video's record and hands out a signed upload URL: a temporary link that allows one upload. It never touches the video itself. | Crée la fiche de la vidéo et donne une URL d'envoi signée : un lien temporaire qui autorise un seul envoi. Elle ne touche jamais la vidéo elle-même. |
| rawUploads | Keeps the original files exactly as uploaded, and signals each new one. | Garde les fichiers d'origine tels qu'ils ont été envoyés, et signale chaque nouveau fichier. |
| transcodeJobs | A queue of videos waiting to be converted. When many uploads arrive at once, they simply wait their turn. | Une file de vidéos en attente de conversion. Quand beaucoup d'envois arrivent en même temps, ils attendent simplement leur tour. |
| transcoders | Transcoding means converting a video. These workers turn one upload into 5 qualities, cut into 2-second segments. | Transcoder, c'est convertir une vidéo. Ces workers transforment un envoi en 5 qualités, découpées en segments de 2 secondes. |
| segments | Storage for the small video pieces every player reads. It is the origin: the original source behind the CDN. | Le stockage des petits morceaux de vidéo que lisent tous les lecteurs. C'est l'origine : la source d'où le CDN copie. |
| metadataDb | Each video's title, status and list of available qualities. | Le titre, le statut et la liste des qualités disponibles de chaque vidéo. |
| videoApi | Gives the player the video's details and the address of its playlist. | Donne au lecteur les informations de la vidéo et l'adresse de sa playlist. |
| viewerApp | The video player. It plays one segment after another and switches quality when the network gets faster or slower. | Le lecteur vidéo. Il joue un segment après l'autre et change de qualité quand le réseau accélère ou ralentit. |
| cdn | A CDN keeps copies of popular files in servers close to viewers. About 95% of plays never reach our own servers. | Un CDN garde des copies des fichiers populaires sur des serveurs proches des spectateurs. Environ 95 % des lectures n'atteignent jamais nos propres serveurs. |

### videoStreaming · Kim uploads a video

| # | English | Français |
| --- | --- | --- |
| 1 | Kim picks a 1.2 GB video. Her studio first asks the upload API to create the video. | Kim choisit une vidéo de 1,2 Go. Son studio demande d'abord à l'API d'envoi de créer la vidéo. |
| 2 | The video gets a record, v_77, with the status UPLOADING. It exists, but it is still empty. | La vidéo reçoit une fiche, v_77, avec le statut UPLOADING. Elle existe, mais elle est encore vide. |
| 3 | The API returns a signed URL. It lets Kim write this one file into storage, and it expires after one hour. | L'API renvoie une URL signée. Elle permet à Kim d'écrire ce seul fichier dans le stockage, et elle expire au bout d'une heure. |
| 4 | The 1.2 GB go straight to storage in 240 parts of 5 MB. If the connection drops, only the missing parts are sent again. | Les 1,2 Go partent directement dans le stockage en 240 morceaux de 5 Mo. Si la connexion coupe, seuls les morceaux manquants sont renvoyés. |
| 5 | Storage signals the new file, and a transcoding job goes into the queue. | Le stockage signale le nouveau fichier, et une tâche de transcodage entre dans la file. |
| 6 | A free transcoder takes the job from the queue. | Un transcodeur libre prend la tâche dans la file. |
| 7 | About 10 minutes later, the video exists in 5 qualities, each cut into 2-second segments, with a playlist listing them. | Environ 10 minutes plus tard, la vidéo existe en 5 qualités, chacune découpée en segments de 2 secondes, avec une playlist qui les liste. |
| 8 | The status changes to READY: the video can now be watched. | Le statut passe à READY : la vidéo peut maintenant être regardée. |

### videoStreaming · Kim watches it on her phone

| # | English | Français |
| --- | --- | --- |
| 1 | Kim opens her video on her phone. The player asks the video API for it. | Kim ouvre sa vidéo sur son téléphone. Le lecteur la demande à l'API vidéo. |
| 2 | The API checks the database: is this video ready, and in which qualities? | L'API vérifie dans la base : cette vidéo est-elle prête, et dans quelles qualités ? |
| 3 | It is ready, in 5 qualities from 240p to 1080p. | Elle est prête, en 5 qualités de 240p à 1080p. |
| 4 | The player does not get the video itself, only the address of its playlist on the CDN. | Le lecteur ne reçoit pas la vidéo elle-même, seulement l'adresse de sa playlist sur le CDN. |
| 5 | On Kim's 4G, the player starts in 720p and asks for the first segment: 2 seconds of video. | Sur la 4G de Kim, le lecteur démarre en 720p et demande le premier segment : 2 secondes de vidéo. |
| 6 | Nobody near Kim has watched this yet, so the CDN fetches the segment once from the origin. | Personne près de Kim ne l'a encore regardée : le CDN va chercher le segment une fois à l'origine. |
| 7 | The CDN keeps a copy. The next viewers nearby will get it directly from the CDN. | Le CDN en garde une copie. Les prochains spectateurs du coin l'obtiendront directement du CDN. |
| 8 | The video starts. The next segments come from the CDN, and if the network gets weak, the player switches to 480p. | La vidéo démarre. Les segments suivants viennent du CDN, et si le réseau faiblit, le lecteur passe en 480p. |

### rateLimiter · roles

| # | English | Français |
| --- | --- | --- |
| apiClients | Partner apps that call the public API. Each has its own API key and plan. | Les applications partenaires qui appellent l'API publique. Chacune a sa propre clé d'API et son forfait. |
| loadBalancer | Shares calls between the gateways. It does not count anything. | Partage les appels entre les passerelles. Il ne compte rien. |
| gateway | Checks every call against its key's limit before any service sees it. Calls over the limit stop here. | Vérifie chaque appel par rapport à la limite de sa clé avant qu'un service ne le voie. Les appels en trop s'arrêtent ici. |
| tokenBuckets | One bucket of tokens per key. Each call takes a token, and tokens refill over time. All gateways share the same buckets, so the count is right whichever gateway gets the call. | Un seau de jetons par clé. Chaque appel prend un jeton, et les jetons se rechargent avec le temps. Toutes les passerelles partagent les mêmes seaux : le compte est juste, quelle que soit la passerelle qui reçoit l'appel. |
| limitRules | The limit of each plan: free gets 100 calls a minute, pro gets 1,000. | La limite de chaque forfait : le gratuit a droit à 100 appels par minute, le pro à 1 000. |
| metrics | Counts rejected calls for each key, to spot abuse and plans that are too tight. | Compte les appels refusés pour chaque clé, pour repérer les abus et les forfaits trop serrés. |
| ordersService | Does the real work, and only for calls that were allowed. | Fait le vrai travail, et seulement pour les appels autorisés. |
| usersService | Another service protected by the same check at the gateway. | Un autre service protégé par la même vérification à la passerelle. |

### rateLimiter · Acme's app makes a call

| # | English | Français |
| --- | --- | --- |
| 1 | Acme's app asks for its list of orders. Its API key in the Authorization header says who is calling. | L'application d'Acme demande sa liste de commandes. Sa clé d'API, dans l'en-tête Authorization, dit qui appelle. |
| 2 | The load balancer can pick any gateway: none of them keeps a count of its own. | Le répartiteur peut choisir n'importe quelle passerelle : aucune ne tient de compte à elle seule. |
| 3 | The gateway asks which plan this key is on. The answer is kept for 60 seconds, so it is not asked on every call. | La passerelle demande à quel forfait cette clé appartient. La réponse est gardée 60 secondes, pour ne pas la redemander à chaque appel. |
| 4 | Pro plan: 1,000 calls a minute, with bursts of up to 20 calls at once. | Forfait pro : 1 000 appels par minute, avec des rafales de 20 appels maximum d'un coup. |
| 5 | One atomic script, a step that cannot be cut in half, refills the bucket for the time that passed, then takes one token. | Un script atomique, une étape qui ne peut pas être coupée en deux, recharge le seau selon le temps écoulé, puis prend un jeton. |
| 6 | There was a token, so the call may pass. The check took about 1 ms. | Il y avait un jeton : l'appel peut passer. La vérification a pris environ 1 ms. |
| 7 | Only now does the orders service see the call. It never has to think about limits. | C'est seulement maintenant que le service de commandes voit l'appel. Il n'a jamais à penser aux limites. |
| 8 | The service answers with Acme's 42 orders. | Le service répond avec les 42 commandes d'Acme. |
| 9 | The answer carries an X-RateLimit-Remaining header: it tells the client how many calls it has left. | La réponse porte un en-tête X-RateLimit-Remaining : il indique au client combien d'appels il lui reste. |
| 10 | Acme's app gets its orders. | L'application d'Acme reçoit ses commandes. |

### rateLimiter · Acme's buggy script calls too fast

| # | English | Français |
| --- | --- | --- |
| 1 | A bug in one of Acme's scripts makes it call the API in a loop, with the same key. This is call number 1,001 this minute. | Un bug dans un script d'Acme le fait appeler l'API en boucle, avec la même clé. C'est le 1 001e appel de la minute. |
| 2 | The call reaches a gateway, like any other call. | L'appel arrive à une passerelle, comme n'importe quel autre. |
| 3 | The gateway tries to take a token from Acme's bucket. | La passerelle essaie de prendre un jeton dans le seau d'Acme. |
| 4 | The bucket is empty. The next token arrives in 0.6 seconds. | Le seau est vide. Le prochain jeton arrive dans 0,6 seconde. |
| 5 | The gateway answers 429 Too Many Requests. The orders service never sees this call, so it stays fast for everyone else. | La passerelle répond 429 Too Many Requests. Le service de commandes ne voit jamais cet appel : il reste rapide pour tous les autres. |
| 6 | The Retry-After header says "try again in 1 second". A well-behaved client waits, then slows down. | L'en-tête Retry-After dit « réessayez dans 1 seconde ». Un client bien élevé attend, puis ralentit. |
| 7 | Every 15 seconds, the metrics system reads the counters. One key with 1,204 rejections stands out: someone should look at it. | Toutes les 15 secondes, le système de métriques lit les compteurs. Une clé avec 1 204 refus se remarque : quelqu'un devrait y jeter un œil. |

### eventDriven · roles

| # | English | Français |
| --- | --- | --- |
| webApp | The shop's website. It only waits for the order to be saved, not for the invoice, the parcel or the email. | Le site de la boutique. Il attend seulement que la commande soit enregistrée, pas la facture, le colis ou l'e-mail. |
| gateway | Routes each call to the right service. Here, orders go to the order service. | Envoie chaque appel au bon service. Ici, les commandes vont au service de commandes. |
| orderService | Saves the order and its event together, then answers. It does not know, or care, who listens to the event. | Enregistre la commande et son événement ensemble, puis répond. Il ne sait pas qui écoute l'événement, et n'a pas à le savoir. |
| orderDb | Orders, plus an outbox table: the event is written in the same transaction as the order, so you never get one without the other. | Les commandes, plus une table outbox (boîte d'envoi) : l'événement est écrit dans la même transaction que la commande, on n'a donc jamais l'un sans l'autre. |
| orderEvents | Keeps every "order placed" event, so each service reads it at its own pace, even after a crash. | Garde chaque événement « commande passée », pour que chaque service le lise à son rythme, même après une panne. |
| billing | Issues the invoice. If billing is down, orders still go through: it catches up later. | Émet la facture. Si la facturation est en panne, les commandes passent quand même : elle rattrape son retard ensuite. |
| shipping | Prepares the parcel, using its own database. | Prépare le colis, avec sa propre base de données. |
| emails | Sends the receipt by email, and tries again if the email provider fails. | Envoie le reçu par e-mail, et réessaie si le prestataire d'e-mail échoue. |
| shippingDb | Shipping's own data. No other service reads it directly. | Les données propres à l'expédition. Aucun autre service ne les lit directement. |
| emailProvider | The outside service that actually delivers the emails. | Le service externe qui livre vraiment les e-mails. |
| deadLetters | A dead-letter queue: events that still fail after 5 tries wait here until someone fixes the problem and replays them. | Une file de lettres mortes : les événements qui échouent encore après 5 essais attendent ici qu'on corrige le problème et qu'on les rejoue. |

### eventDriven · Ana places an order

| # | English | Français |
| --- | --- | --- |
| 1 | Ana confirms her basket: 3 items for 58.90 €. Her browser sends a POST to create the order. | Ana valide son panier : 3 articles pour 58,90 €. Son navigateur envoie un POST pour créer la commande. |
| 2 | The gateway passes the order to the order service. | La passerelle transmet la commande au service de commandes. |
| 3 | The order and its "order placed" event are saved in one transaction: either both are saved, or neither is. | La commande et son événement « commande passée » sont enregistrés dans une seule transaction : soit les deux, soit aucun. |
| 4 | The order is safely saved, so the order service answers 201 Created. | La commande est bien enregistrée : le service de commandes répond 201 Created. |
| 5 | Ana sees "Thank you" after about 60 ms. Billing, shipping and email have not even started yet, and she does not need to wait for them. | Ana voit « Merci » après environ 60 ms. La facturation, l'expédition et l'e-mail n'ont même pas commencé, et elle n'a pas besoin de les attendre. |
| 6 | A relay reads the outbox table and publishes the event to the event log. | Un relais lit la table outbox et publie l'événement dans le journal d'événements. |
| 7 | Billing reads the event and issues the invoice. | La facturation lit l'événement et émet la facture. |
| 8 | Shipping reads the same event, on its own. Neither service waits for the other. | L'expédition lit le même événement, de son côté. Aucun service n'attend l'autre. |
| 9 | Shipping adds a parcel to pack in its own database. | L'expédition ajoute un colis à préparer dans sa propre base de données. |
| 10 | The email service reads the event too. | Le service d'e-mails lit lui aussi l'événement. |
| 11 | The receipt is sent to Ana. If sending failed 5 times in a row, the event would go to the dead-letter queue to be fixed and replayed. | Le reçu est envoyé à Ana. Si l'envoi échouait 5 fois de suite, l'événement partirait dans la file de lettres mortes, pour être corrigé et rejoué. |

### monolith · roles

| # | English | Français |
| --- | --- | --- |
| browser | The user's web browser. Pages and API calls all go to one place. | Le navigateur de l'utilisateur. Les pages et les appels d'API vont tous au même endroit. |
| app | A monolith: one program that contains every feature. One thing to deploy, one place to look when something breaks. | Un monolithe : un seul programme qui contient toutes les fonctionnalités. Une seule chose à déployer, un seul endroit où chercher quand ça casse. |
| database | One database for all the data, with real transactions across it: a change to several tables succeeds or fails as a whole. | Une seule base pour toutes les données, avec de vraies transactions : une modification sur plusieurs tables réussit ou échoue d'un seul bloc. |

### monolith · Eva opens her dashboard

| # | English | Français |
| --- | --- | --- |
| 1 | Eva opens the app. Her browser asks for her dashboard page. | Eva ouvre l'application. Son navigateur demande sa page de tableau de bord. |
| 2 | One query fetches her projects and their tasks together, with a JOIN. That is easy because both live in the same database. | Une seule requête récupère ses projets et leurs tâches ensemble, avec une jointure (JOIN). C'est simple, car les deux sont dans la même base. |
| 3 | 12 rows come back in 4 ms, over a connection the app keeps open and reuses (a connection pool). | 12 lignes reviennent en 4 ms, par une connexion que l'application garde ouverte et réutilise (un pool de connexions). |
| 4 | The page is ready in about 30 ms. Everything happened inside one program, with no network trip between services. | La page est prête en environ 30 ms. Tout s'est passé dans un seul programme, sans aller-retour réseau entre des services. |
