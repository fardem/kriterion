# Kriterion

[English](README.md) · [Deutsch](README-de.md) · Türkçe

![Node](https://img.shields.io/badge/Node-22-informational)
![Docker](https://img.shields.io/badge/Docker-Compose-informational)
![Lisans](https://img.shields.io/badge/Lisans-MIT-informational)

Toplanan ve değerlendirilen şeyler için kendi sunucunda barındırılan bir arşiv:
cihazlar, malzemeler, modeller, prototipler, tedarik kaynakları. Her öğede
fotoğraflar, kısa videolar, ses dosyaları, kendi ölçütlerine göre bir
değerlendirme, yorumlar, test günleri, bağlantılar ve dosyalar bulunur.

![Öğelere genel bakış](docs/screenshots/overview.webp)

Her şey kendi sunucunda kalır: üçüncü taraflarda hesap yok, telemetri yok,
harici yazı tipi yok, CDN yok. Veritabanı, içindeki fotoğraflar, videolar ve ses
dosyalarıyla bir bütün olarak şifrelidir (SQLCipher, AES-256). “Dosyalar”
altındaki her dosya tek tek şifrelenmiş (AES-256-GCM) olarak `data/files/`
altında durur, anahtarı veritabanındadır.

Node.js, Express, SQLCipher (`better-sqlite3-multiple-ciphers`), `sharp`,
`nodemailer`, `mediainfo.js`, ffmpeg ve `exif-reader` ile geliştirildi. Ön yüz
hiçbir framework kullanmaz.

Bu dosya kurulumu ve işletimi anlatır, kullanımı [Kılavuz](manual-tr.md)
anlatır.

**İçindekiler**

- [Özellikler](#özellikler)
- [Kimin için](#kimin-için)
- [Kurulum](#kurulum)
- [Yapılandırma](#yapılandırma)
- [Anahtar](#anahtar)
- [Yedekleme](#yedekleme)
- [Güncelleme](#güncelleme)
- [Reverse proxy arkasında](#reverse-proxy-arkasında)
- [Document Server](#document-server)
- [Videolar için proxy](#videolar-için-proxy)
- [Sunucu komutları](#sunucu-komutları)
- [Sorun giderme](#sorun-giderme)
- [Kendi betiklerle programlama arayüzü](#kendi-betiklerle-programlama-arayüzü)
- [Bu kod nasıl yazıldı](#bu-kod-nasıl-yazıldı)
- [Lisans](#lisans)

## Özellikler

| | |
|---|---|
| Öğeler | başlık, açıklama, kategori, etiketler, bağlantılar, fotoğraflar, kısa videolar ve ses dosyaları |
| Dosyalar | dosya başına 2 GB'a kadar, 4 GB'a kadar ayarlanabilir; yarıda kalan bir yükleme devam eder; klasörler, döşeme ya da liste, metin, Office ve PDF için de küçük resimler; silinen dosyalar 30 gün çöp kutusunda kalır |
| Video ve ses | tarayıcıda oynatma, kaldığı yerden devam eder; istenirse H.264 biçiminde daha küçük bir proxy, `mkv`, `avi`, `wmv` ve `flv` için de; MediaInfo'daki gibi teknik bilgiler |
| Office | bir [Document Server](#document-server) üzerinden görüntüleme ve düzenleme |
| Değerlendirme | 1 ile 5 arası yıldız ve ağırlık verilen kendi ölçütlerin, bunlardan ağırlıklı bir ortalama |
| Yorumlar | not, rapor ya da son tarihli görev, yanında resimler ve videolar |
| Test günleri | tarihli, puan ve etiketlerle |
| Karşılaştırma | birden çok öğe yan yana, ölçüt ölçüt |
| Arama ve filtreleme | başlık, açıklama, kategori, etiketler, bağlantılar ve yorumlarda tam metin arama; filtreler görünüm olarak kaydedilebilir |
| Birden çok kullanıcı | üç rol, her katkı yazarıyla, iki adımlı doğrulama |
| Yedekleme | şifreli, sistem çalışırken, tek komutla geri yüklenir; ayrıca JSON dışa aktarma |
| Diller | İngilizce, Almanca, Türkçe |

![Fotoğrafları ve değerlendirmesiyle bir öğe](docs/screenshots/entry.webp)
![Yan yana öğeler](docs/screenshots/compare.webp)
![Bir öğenin dosyaları](docs/screenshots/files.webp)
<img src="docs/screenshots/phone.webp" alt="Telefonda Kriterion" width="300">

## Kimin için

Bir kişi ya da birbirini tanıyan küçük bir grup için, Docker çalışan bir sunucu
ya da NAS ile. Birbirini tanımayan çok sayıda kullanıcı için değil.

- Ölçütler bir kurulumdaki bütün öğeler için geçerlidir. Birden çok konu alanı
  birden çok kurulum ister.
- Şifreleme diskteki dosyaları korur, kullanıcıları birbirinden korumaz.
  Kurulumu işleten kişi her şeyi okuyabilir.
- Anahtar olmadan veriler kaybolur. Kurtarma yolu yoktur.
- E-posta isteğe bağlıdır. E-posta olmadan davet ve sıfırlama bağlantıları elle
  iletilir.

## Kurulum

Gereksinim: Docker Compose ile Docker, `amd64` ya da `arm64` üzerinde.
Kriterion'a iki dosya gerekir:

```bash
mkdir kriterion && cd kriterion
curl -fsSLo docker-compose.yml https://raw.githubusercontent.com/fardem/kriterion/main/docker-compose.example.yml
curl -fsSLo .env https://raw.githubusercontent.com/fardem/kriterion/main/.env.example
docker compose up -d
```

İçindeki bütün değerler boş kalsa bile `.env` var olmalıdır. Image [Docker
Hub](https://hub.docker.com/r/fardem/kriterion) üzerinden gelir. Ardından
Kriterion `http://<server>:3100` adresinden erişilebilir. İlk açılışta dil,
kullanıcı adı ve parola (en az on karakter) belirlenir. Bu hesap sahip
yöneticidir. Geri kalan her şey arayüzde ayarlanır, bkz.
[Kılavuz](manual-tr.md).

[Yedeklemeyi geri yükleme](#yedeklemeyi-geri-yükleme) ve [Anahtarı
değiştirme](#anahtarı-değiştirme) için image içindeki iki betik gerekir:

```bash
docker compose run --rm --no-deps kriterion cat backuptool.sh > backuptool.sh
docker compose run --rm --no-deps kriterion cat keytool.sh > keytool.sh
chmod +x backuptool.sh keytool.sh
```

### Image'ı kendin oluşturma

```bash
git clone https://github.com/fardem/kriterion.git && cd kriterion
cp docker-compose.example.yml docker-compose.yml && cp .env.example .env
sed -i 's#image: fardem/kriterion:.*#build: .#' docker-compose.yml
docker compose up -d --build
```

İki betik de o zaman klasörde hazırdır. Güncelleme: `git pull`, ardından son
satır yeniden.

## Yapılandırma

| Dosya | Ayar | boş ya da değiştirilmemişse |
|---|---|---|
| `.env` | `ENCRYPTION_KEY`: veritabanının anahtarı | anahtar `data/encryption.key` içinde durur, bkz. [Anahtar](#anahtar) |
| `.env` | `BEHIND_PROXY=1`: önünde HTTPS kullanan bir reverse proxy | doğrudan erişim, bkz. [Reverse proxy arkasında](#reverse-proxy-arkasında) |
| `.env` | `PUBLIC_ADDRESS`: dışarıdan erişilen adres, örneğin `https://kriterion.example.com` | e-postayla bağlantı yok, kayıt olma yok |
| `.env` | `DOCUMENT_SERVER_…` ve `INTERNAL_ADDRESS` | [Document Server](#document-server) yok |
| `docker-compose.yml` | port, `"3100:3000"` içindeki soldaki değer | 3100 |
| `docker-compose.yml` | yedekleme klasörü: volume ve `BACKUP_DIR` | `./kriterion-backup`, bkz. [Yedekleme](#yedekleme); `BACKUP_DIR` olmadan yedekleme yapılamaz |
| `docker-compose.yml` | `TZ`: günlüğün ve yeni yedeklemelerin adlarının saat dilimi | `Europe/Berlin` |
| `docker-compose.yml` | `tmpfs` ve `devices`: proxy'ler için bellek ve Quick Sync | 2 GB, dönüştürmeyi işlemci yapar, bkz. [Videolar için proxy](#videolar-için-proxy) |

Bir değişiklik `docker compose up -d` ile geçerli olur. Geçersiz bir adres
günlükte uyarı olarak görünür; başlatma devam eder.

Posta hesabı arayüzde, “Posta gönderimi” kartında ayarlanır. E-postalar yalnızca
şifreli gönderilir, SSL/TLS ya da STARTTLS ile; posta sunucusu ikisini de
sunmuyorsa hiçbir şey gönderilmez.

## Anahtar

`ENCRYPTION_KEY` yoksa ilk başlatma bir anahtar üretir ve onu
`data/encryption.key` olarak veritabanının yanına koyar. Bu durumda `data/`
klasörünü kopyalayan kişi, verileri ve anahtarı birlikte almış olur. Anahtarı
`.env` dosyasına taşımak için:

1. Değeri `data/encryption.key` dosyasından ya da “Sürüm ve şifreleme” kartından
   kopyala (kartı yalnızca sahip yönetici görür).
2. `.env` dosyasına yaz: `ENCRYPTION_KEY=<value>`
3. `docker compose up -d`
4. Günlükte `Key loaded from ENCRYPTION_KEY.` yazar. Ancak ondan sonra
   `data/encryption.key` dosyasını sil.

Anahtarı ayrıca parola yöneticisinde sakla. **`.env` ve `data/` aynı yedeklemeye
konmamalıdır.** `.env` içindeki başka bir değer veritabanını açmaz; anahtarı
yalnızca `keytool.sh` değiştirir.

### Anahtarı değiştirme

Anahtar, örneğin bir `data/` kopyasıyla, başkalarının eline geçmiş olabilirse
gerekir.

```bash
./keytool.sh show
./keytool.sh change
```

`show` hiçbir şeyi değiştirmez. `change` önce onay sorar, Kriterion'u durdurur,
`.env` dosyasını `.env.before-key-change-<timestamp>` adıyla, `data/` klasörünü
`data/files/` dışında `../kriterion-data-before-key-change-<timestamp>` adıyla
kopyalar, anahtarı değiştirir ve yeniden başlatır. Değişiklik başarısız olursa
Kriterion durdurulmuş kalır ve çıktı geri dönüş yolunu bildirir.

- Eski yedeklemeler yalnızca eski anahtarla açılır. Onu parola yöneticisine koy;
  kopyalarda bulunur, `.env` dosyasından geldiyse orada da yorum satırı olarak
  durur.
- Hemen yeni bir yedekleme oluştur. Parolalar ve oturumlar geçerli kalır.
- `data/files/` altındaki dosyaların anahtarı değişmez. Veritabanının eski bir
  kopyasına ve eski anahtara sahip olan kişi onları okumaya devam edebilir.
  Koruma: dosyayı sil ve yeniden yükle.

## Yedekleme

| | Yedekleme | `data/` kopyası | JSON dışa aktarma |
|---|---|---|---|
| ne için | acil durum, sistem çalışırken | acil durum, sunucu durdurulmuşken | taşıma, paylaşma |
| eksiksiz | evet | evet | hayır: yalnızca öğeler, dosyalar “Önizleme ve dışa aktarma sınırı” değerine kadar |
| okunabilir | yalnızca anahtarla | yalnızca anahtarla | **herkes tarafından, şifresiz** |

Yedekleme ve JSON dışa aktarma Ayarlar › Yedekleme altında başlatılır.
Veritabanı yazılırken Kriterion yanıt vermez; kart süreyi önceden gösterir.
`data/` kopyası için önce Kriterion'u durdur (`docker compose stop`).

Yedekleme klasöründe her yedekleme için bir `kriterion-<timestamp>.sqlite` ile
dosyalarının listesi, `kriterion-files/` içinde de `data/files/` altındaki her
dosya bir kez bulunur. Klasörde veritabanı ve bütün dosyalar için yer olmalıdır.
Proje klasörünün dışında, en iyisi başka bir diskte olması daha iyidir;
`docker-compose.yml` içinde yalnızca sol taraf değişir:

```yaml
      - ../kriterion-backup:/app/backup
```

### Yedeklemeyi geri yükleme

- `./backuptool.sh list` bütün yedeklemeleri zaman, sürüm, dosyalar, anahtar ve
  şemayla listeler.
- `./backuptool.sh show 2` içeriği ve çalışan durumla farkı gösterir.
- `./backuptool.sh check 2` ayrıca yedeklemenin geri yüklenip yüklenemeyeceğini
  gösterir.
- `./backuptool.sh restore 2` denetler, onay sorar, Kriterion'u durdurur, güncel
  durumun yedeklemesini oluşturur, seçileni geri yükler ve yeniden başlatır.
  Çıktı, geri dönüş komutuyla biter. Çalışan veritabanı okunamıyorsa onun
  yedeklemesi ve geri dönüş yolu olmaz.

Seçim, `list` çıktısındaki numara (1 en yenisidir), addaki zaman
(`YYYY-MM-DD-hh-mm-ss`, tarihe kadar kısaltılabilir) ya da yerel saattir
(`DD.MM.YYYY hh:mm`).

`restore` başarısız olursa Kriterion durdurulmuş kalır ve ileti işi tamamlayan
çağrıyı bildirir. Bir yedekleme yalnızca oluşturulduğu anahtarla açılır: bir
anahtar değişikliğinden eskiyse önce eski değeri `ENCRYPTION_KEY` olarak yaz.

Silinmiş tek bir dosya için `restore` gerekmez: sahip yönetici onu öğedeki
“Silinen dosyalar …” ile çöp kutusundan ya da bir yedeklemeden geri alır.

## Güncelleme

Önce bir yedekleme oluştur. Nelerin değiştiği [CHANGELOG](CHANGELOG.md) içinde
yazar; bir sürümün başındaki kutu yapılması gerekeni söyler. Sonra
`docker-compose.yml` içine yeni sürümü yaz:

```yaml
    image: fardem/kriterion:0.63.0
```

```bash
docker compose pull && docker compose up -d
```

“Sürüm ve şifreleme” kartı sürümü gösterir. Ardından `backuptool.sh` ve
`keytool.sh` betiklerini [Kurulum](#kurulum) bölümündeki gibi yeniden al. Sabit
bir sürüm `latest` etiketinden iyidir: yalnızca sen değiştirince değişir.

**Eski sürüme dönme:** `docker-compose.yml` içine eski sürümü yaz,
`docker compose pull` çalıştır ve güncellemeden önceki yedeklemeyi
`./backuptool.sh restore <timestamp>` ile geri yükle. Bu, eski sürümü başlatır.

**Kendi oluşturduğun image'dan hazır image'a geçme:** bir yedekleme oluştur,
`docker-compose.yml` içindeki `build: .` satırını yukarıdaki `image:` satırıyla
değiştir ve güncelleme komutunu çalıştır. `data/`, `.env` ve yedeklemeler kalır;
klasördeki kaynak kod artık gerekmez. `docker-compose.example.yml` içindeki
`read_only` satırından `cap_add` satırına kadar olan satırlar container'ı
kısıtlar ve isteğe bağlıdır.

## Reverse proxy arkasında

Dışarıya yalnızca HTTPS üzerinden aç ve o zaman `.env` dosyasına
`BEHIND_PROXY=1` yaz. nginx için:

```nginx
server {
    listen 443 ssl;
    server_name kriterion.example.com;
    ssl_certificate     /etc/letsencrypt/live/kriterion.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/kriterion.example.com/privkey.pem;

    client_max_body_size 4g;
    proxy_read_timeout 1h;
    gzip on;
    gzip_types application/json;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_request_buffering off;
        proxy_buffering off;
    }
}
```

- `client_max_body_size`: bir içe aktarma bütün dışa aktarma dosyasını tek
  istekte gönderir, bir yükleme 40 fotoğrafa kadar. Kriterion kendi sınırlarını
  kendisi denetler.
- `proxy_read_timeout`: çok fotoğraflı bir içe aktarma birkaç dakika sürer. Bu
  satır olmadan nginx 60 saniye sonra 504 bildirir, içe aktarma ise sürer.
- `buffering` içeren iki satır: yoksa nginx fotoğrafları, dosyaları ve videoları
  şifresiz olarak geçici dosyalara yazar.

Bağlantı özel bir ağdan geliyorsa Kriterion, isteği gönderenin adresini
`X-Forwarded-For` içindeki son değerden alır. **3100 portuna oradan erişen
herkes bu header'ı ayarlayıp giriş deneme sınırını aşabilir.** Proxy aynı
sunucuda çalışıyorsa `docker-compose.yml` içindeki `"127.0.0.1:3100:3000"` bu
yolu kapatır. `BEHIND_PROXY` değiştirilince HTTPS üzerinden giriş yapmış
herkesin oturumu kapanır.

**CrowdSec** (AppSec) 10 MB üzerindeki istekleri 403 ile reddeder. NPMplus'ta
“Custom Locations” altında `~` ve
`^/api/(import|uploads/[0-9a-f]+|(items|comments)/[0-9]+/(photos|videos|audio|comments|images))$`
yoluyla, hedefi host'takiyle aynı bir location oluştur ve orada “Disable
Crowdsec Appsec” ile “Disable Request Buffering” seçeneklerini aç.
`^/api/attachments/[0-9]+/raw$` yoluyla ikinci bir location “Disable Response
Buffering” alır. Yolda süslü parantez kullanma: nginx onları blok olarak okur.
CrowdSec ya da fail2ban için `POST /api/login` şu yanıtları verir: 401 (ad ya da
parola yanlış), 429 (çok fazla deneme) ve 403 (hesap kilitli).

## Document Server

Kriterion, Euro-Office ya da OnlyOffice ile `docx`, `doc`, `odt`, `rtf`, `xlsx`,
`xls`, `ods`, `pptx`, `ppt` ve `odp` dosyalarını “Önizleme ve dışa aktarma
sınırı” değerine kadar gösterir ve düzenler. Resimler, PDF ve metin için
Document Server gerekmez. Kurulumu: [Euro-Office
belgeleri](https://github.com/Euro-Office/documentation).

**Her Office dosyası ve her PDF, Document Server'ın önbelleğinde şifresiz
durur**, kimse onları açmasa bile: ilk sayfanın küçük resmini o hesaplar.

Document Server'da `JWT_SECRET` en az 32 karakter ister. Kriterion ile aynı
Docker ağındaysa ayrıca `ALLOW_PRIVATE_IP_ADDRESS=true` gerekir, yoksa oradan
hiçbir dosya almaz. Bu durum için Kriterion'un `.env` dosyasında:

```sh
DOCUMENT_SERVER_ADDRESS=https://office.example.com
DOCUMENT_SERVER_SECRET=<value>
DOCUMENT_SERVER_INTERNAL_ADDRESS=http://euro-office:80
INTERNAL_ADDRESS=http://kriterion:3000
```

`DOCUMENT_SERVER_SECRET`, `JWT_SECRET` değeridir. Tarayıcı
`DOCUMENT_SERVER_ADDRESS` adresini kullanır. İki iç adres container'lar
arasındaki yol içindir; onlar olmadan `DOCUMENT_SERVER_ADDRESS` ve
`PUBLIC_ADDRESS` geçerlidir. İki Compose dosyası ortak bir ağ ister
(`external: true` ile `networks:`).

Ardından gösterimi Ayarlar › Kurulum › “Belgeler” altında aç. Oradaki
“Bağlantıyı denetle”, iki sunucu arasındaki yolu ve tarayıcının yolunu denetler.

## Videolar için proxy

Kriterion, “Dosyalar” altındaki videolar için istenirse daha küçük bir sürüm,
proxy oluşturur: AAC ile H.264, kısa kenarda en çok 1080 piksel. Tarayıcı
proxy'yi oynatır, “İndir” orijinali verir. Bunu sahip yönetici Ayarlar › Kurulum
› “Proxy” altında açar ve bit hızını orada ayarlar.

Bir video şunlardan biri geçerliyse proxy alır: kısa kenarda 1080 pikselden
fazla, 8 bit ve 4:2:0 ile H.264 değil, ses AAC, MP3 ya da Opus değil, 12 Mbit/s
üzerinde ya da uzantı `mkv`, `avi`, `wmv` veya `flv`. Yedekleme ve dışa aktarma
proxy içermez; Kriterion onları yeniden oluşturur.

ffmpeg proxy'yi `/tmp` içine, belleğe yazar. Bu satır olmadan Kriterion
dönüştürmez:

```yaml
    tmpfs:
      - /tmp:size=2g
```

Sığmayan bir proxy oluşturulmaz. 2 GB, varsayılan olan 5 Mbit/s ile yaklaşık 50
dakikaya yeter. Sunucu belleği diske takas ediyorsa proxy'nin bir kısmı oraya
şifresiz düşebilir.

**Quick Sync:** bir Intel grafik birimi daha hızlı kodlar. Bir N100 üzerinde
saniyede 60 kare 4K bir saat yaklaşık 30 dakika sürdü, işlemciyle iki ile iki
buçuk saat. `docker-compose.yml` içinde:

```yaml
    devices:
      - /dev/dri:/dev/dri
```

Sunucuya `i915` çekirdek sürücüsünün firmware'i gerekir: Debian 12'de
`firmware-misc-nonfree` (`bookworm-backports` içinden:
`firmware-intel-graphics`), Debian 13'te `firmware-intel-graphics`; ardından
sunucuyu yeniden başlat. “Proxy” kartı sürücüyü ya da dönüştürmeyi neden
işlemcinin yaptığını bildirir. `arm64` üzerinde dönüştürmeyi her zaman işlemci
yapar.

## Sunucu komutları

Bu komutlar `docker-compose.yml` dosyasının bulunduğu klasörde çalışır ve her
değişiklikten önce onay sorar. Çıktıları Almancadır; `evet`, `ja` ve `yes`
yanıtlarını kabul ederler. Kullanıcılardaki ve anahtardaki değişiklikler
güvenlik günlüğünde görünür.

| Komut | Etkisi |
|---|---|
| `docker compose exec kriterion node usertool.js list` | kullanıcılar, rol, iki adımlı doğrulama |
| `docker compose exec kriterion node usertool.js password <name>` | yeni parola belirle; kullanıcının bütün oturumları biter |
| `docker compose exec kriterion node usertool.js twofactor <name>` | iki adımlı doğrulamayı kapat |
| `docker compose exec kriterion node usertool.js remove <name>` | hesabı kaldır; öğeler ve katkılar kalır |
| `docker compose exec kriterion node usertool.js owner <name>` | bir kullanıcıyı sahip yönetici yap |
| `./keytool.sh show`, `change` | anahtarı göster ya da değiştir, bkz. [Anahtarı değiştirme](#anahtarı-değiştirme) |
| `./backuptool.sh list`, `show`, `check`, `restore` | yedeklemeleri görüntüle ve geri yükle, bkz. [Yedeklemeyi geri yükleme](#yedeklemeyi-geri-yükleme) |

Container çalışmıyorsa `docker compose exec` yerine `docker compose run --rm`
kullanılır.

## Sorun giderme

Günlük: `docker compose logs --tail 30 kriterion`

| Durum | Çözüm |
|---|---|
| Artık kimse giriş yapamıyor | `usertool.js password <name>`, bkz. [Sunucu komutları](#sunucu-komutları) |
| Telefon ve kurtarma kodları kayıp | `usertool.js twofactor <name>` |
| Başlatma `No key:` ya da `does not open` ile duruyor | bu veritabanının anahtarını `.env` dosyasına yaz; hiçbir şey değişmedi, yeni anahtar oluşmadı |
| `ENCRYPTION_KEY` ayarlı olduğu halde veritabanının yanındaki anahtar için uyarı | `.env` okunmadı; dosyayı denetle |
| `No space left on the disk` | yer aç, yeniden başlat; hiçbir şey kaybolmaz |
| Başlatmada `Not enough space to move` | dosyalar veritabanından `data/files/` klasörüne taşınıyor; günlüğün bildirdiği yeri aç |
| `WARNING: this is version …` | eski bir sürüm daha yeni bir veritabanında çalışıyor, bkz. [Güncelleme](#güncelleme) |
| Yükleme: “öndeki reverse proxy'nin geçirdiğinden büyük” | proxy'deki sınırı yükselt (`client_max_body_size`) |
| Yükleme: “Öndeki reverse proxy isteği reddetti (403)” | proxy'nin günlüğüne bak; CrowdSec için bkz. [Reverse proxy arkasında](#reverse-proxy-arkasında) |
| İçe aktarma 504 ile bitiyor | sürmeye devam eder: birkaç dakika sonra genel bakışa bak, ikinci kez başlatma |
| Test postası: “Posta sunucusu STARTTLS sunmuyor” | “Posta gönderimi” kartında SSL/TLS seç, genelde port 465 |

## Kendi betiklerle programlama arayüzü

Yazma istekleri bir CSRF token'ı gerektirir. Sunucu onu girişte `kriterion_csrf`
cookie'si olarak ayarlar (proxy arkasında HTTPS üzerinden:
`__Host-kriterion_csrf`). Değeri `x-csrf-token` header'ına yazılır, yoksa yanıt
403 olur:

```bash
curl -c cookies.txt -X POST http://<server>:3100/api/login \
  -H 'content-type: application/json' -d '{"user":"<name>","password":"<password>"}'
TOKEN=$(awk '/kriterion_csrf/ { print $7 }' cookies.txt)
curl -b cookies.txt -X POST http://<server>:3100/api/items \
  -H 'content-type: application/json' -H "x-csrf-token: $TOKEN" -d '{"title":"<title>"}'
```

| İstek | Etkisi |
|---|---|
| `filename`, `size`, `modified` (1970'ten beri ms) ile `POST /api/items/<id>/uploads` | bir yükleme başlatır; `id` ve `received` döndürür |
| `content-type: application/octet-stream` ve `upload-offset: <received>` ile `PUT /api/uploads/<id>` | 8 MB'lık bir parça; sonuncusunun yanıtı öğenin kendisidir |
| `filename` ile `PUT /api/attachments/<id>` | kendi dosyanı yeniden adlandırır; uzantı kalır |
| `GET /api/attachments/<id>/info`, `GET /api/photos/<id>/info` | resimler, video, ses, Office ve PDF için “Bilgi”, JSON olarak |

## Bu kod nasıl yazıldı

Ağustos ile Aralık 2026 arasında [Claude Code](https://claude.com/claude-code)
ile yazıldı. Fikir, konsept ve tasarım: [Faruk
Demirtaş](https://github.com/fardem). Ekran görüntülerindeki ürün fotoğrafları
yapay zekâ ile oluşturuldu.

## Lisans

Kriterion MIT lisansı altındadır, bkz. [LICENSE](LICENSE). Kullanılabilir,
değiştirilebilir, dağıtılabilir ve satılabilir; lisans metni ve telif hakkı
bildirimi birlikte verilir. Garanti yok, sorumluluk yok.

Docker image'ı ayrıca ffmpeg ve `libx264` (GPL), `libvips` (LGPL) ve kendi
lisansları altında başka yazılımlar içerir. [THIRD-PARTY.md](THIRD-PARTY.md) her
birinin lisansını, metninin image içindeki yerini ve kaynak kodunu bildirir.
