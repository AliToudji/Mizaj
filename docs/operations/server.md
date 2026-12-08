# السيرفر وقاعدة البيانات

> **الحالة:** الإنتاج يعمل — PostgreSQL وقواعد البيانات والـ API منشورة.
> **آخر تحديث:** 2026-12-08
> **النطاق:** سيرفر Ali Mizaj على ArtificialLabs (بيئة التطوير/الاستضافة الحالية).

---

## 1. العتاد والنظام

| البند | القيمة |
| --- | --- |
| المعالج | 4 vCPU — Intel Xeon E5-2690 @ 2.90GHz |
| الذاكرة | 3.8 GiB RAM |
| القرص | 25 GB — root 22 GB |
| المساحة الحرة | ~13 GB بعد إنشاء swap |
| النظام | Ubuntu 24.04.2 LTS |
| النواة | 6.8.0-142-generic |
| الحاويات | لا يوجد Docker — الخدمات تعمل مباشرة على النظام |

### الخدمات الحالية

| الخدمة | المنفذ | الحالة |
| --- | --- | --- |
| SSH | 22 | يعمل |
| cloudflared | محلي `20242` | يعمل (نفق Cloudflare) |
| asynctric-web | 80 | يعمل (صفحة مؤقتة) |
| PostgreSQL 16 | `127.0.0.1:5432` | يعمل — محلي فقط |
| mizaj-api | `127.0.0.1:8787` | يعمل — API التطبيق (systemd) |
| mizaj-bot | — | يعمل — بوت تلغرام (وكيل مستقل) |
| ailabs-agent | 3002 | خدمة المنصة |

---

## 2. الذاكرة والـ swap

### zram

| البند | القيمة |
| --- | --- |
| الجهاز | `/dev/zram0` |
| الحجم المنطقي | **7.6 GB** (`ram * 2`) |
| الخوارزمية | `zstd` |
| الأولوية | `100` |
| النوع | swap مضغوط داخل RAM |

ملف الإعداد:

```text
/etc/systemd/zram-generator.conf.d/99-mizaj.conf
```

```ini
[zram0]
zram-size = ram * 2
compression-algorithm = zstd
swap-priority = 100
```

### swap على القرص

| البند | القيمة |
| --- | --- |
| الملف | `/swapfile` |
| الحجم | **4 GB** |
| الأولوية | `10` |
| الثبات | مضاف إلى `/etc/fstab` |

```text
/swapfile none swap sw,pri=10 0 0
```

### ضبط النواة

الملف: `/etc/sysctl.d/99-mizaj.conf`

```ini
vm.swappiness = 100
vm.vfs_cache_pressure = 50
vm.dirty_ratio = 15
vm.dirty_background_ratio = 5
vm.page-cluster = 0
vm.min_free_kbytes = 65536
kernel.sched_autogroup_enabled = 0
```

**النتيجة:** إجمالي swap = **11 GB** (7.6 GB zram + 4 GB قرص)، مع أفضلية لـ zram.

---

## 3. PostgreSQL 16

### التثبيت

- PostgreSQL **16.16** من مستودعات Ubuntu.
- Cluster: `16/main`.
- Data directory: `/var/lib/postgresql/16/main`.
- السجل: `/var/log/postgresql/postgresql-16-main.log`.
- الخدمة: `postgresql.service` — مفعّلة عند الإقلاع.
- الاستماع: `127.0.0.1:5432` فقط.
- المصادقة: `scram-sha-256` للاتصالات TCP المحلية.

### الضبط

الملف: `/etc/postgresql/16/main/conf.d/99-mizaj.conf`

| الإعداد | القيمة | السبب |
| --- | --- | --- |
| `listen_addresses` | `localhost` | منع الوصول الخارجي |
| `max_connections` | `50` | تطبيق صغير + pool |
| `shared_buffers` | `1GB` | ~26% من RAM |
| `effective_cache_size` | `2GB` | تقدير cache للنظام |
| `work_mem` | `16MB` | عمليات الفرز/الـ hash |
| `maintenance_work_mem` | `256MB` | vacuum / indexes |
| `temp_buffers` | `16MB` | جداول مؤقتة |
| `wal_buffers` | `16MB` | كتابة WAL |
| `max_wal_size` | `2GB` | تقليل checkpoints |
| `min_wal_size` | `512MB` | احتفاظ معقول بـ WAL |
| `checkpoint_completion_target` | `0.9` | توزيع الكتابة |
| `checkpoint_timeout` | `15min` | تقليل الضغط |
| `wal_compression` | `zstd` | تقليل حجم WAL |
| `random_page_cost` | `1.1` | SSD |
| `effective_io_concurrency` | `200` | SSD |
| `maintenance_io_concurrency` | `100` | صيانة أسرع |
| `max_parallel_workers` | `4` | 4 vCPU |
| `max_parallel_workers_per_gather` | `2` | توازن |
| `autovacuum_max_workers` | `3` | تنظيف تلقائي |
| `autovacuum_naptime` | `30s` | اكتشاف التغييرات أسرع |
| `jit` | `off` | استعلامات OLTP صغيرة |
| `shared_preload_libraries` | `pg_stat_statements` | مراقبة الاستعلامات |
| `password_encryption` | `scram-sha-256` | أمان كلمات المرور |

### ضوابط إضافية

```ini
idle_in_transaction_session_timeout = 60s
temp_file_limit = 1GB
track_io_timing = on
log_min_duration_statement = 500ms
```

- `idle_in_transaction_session_timeout`: يمنع الجلسات الخاملة داخل معاملة من حجز الموارد.
- `temp_file_limit`: يحد من ملفات الفرز المؤقتة.
- `track_io_timing`: يحسّن إحصاءات `pg_stat_statements`.
- `log_min_duration_statement`: يسجل الاستعلامات الأبطأ من 500ms.

---

## 4. قواعد البيانات

| القاعدة | الاستخدام | المالك | الحالة |
| --- | --- | --- | --- |
| `mizaj` | بوت تلغرام — جداول `users`, `posts`, `ratings`, `works` | `mizaj` | يعمل — لا تعدّلها من تطبيق الويب |
| `mizaj_app` | تطبيق الويب — المخطط الكامل في `migrations/001_init.sql` | `mizaj` | يعمل — 12 نشاطًا تجريبيًا |
| `mizaj_test` | اختبارات التكامل | `mizaj` | مهيأة ومُرحّلة |

> عزل قاعدة التطبيق عن قاعدة البوت قرار موثق في [ADR 0004](../adr/0004-app-database-isolation.md).

### بيانات الاعتماد

| الملف | الاستخدام | الصلاحيات |
| --- | --- | --- |
| `/root/.mizaj-db.env` | اتصال البوت/الإدارة بقاعدة `mizaj` | `600` |
| `/etc/mizaj/api.env` | متغيرات الـ API، ومنها `DATABASE_URL` لقاعدة `mizaj_app` | `600` |

```env
# /root/.mizaj-db.env
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=mizaj
DB_USER=mizaj
DB_PASSWORD=...
DATABASE_URL=postgresql://mizaj:...@127.0.0.1:5432/mizaj
```

> لا تُرفع هذه القيم إلى Git، ولا تُطبع في السجلات أو المحادثات.

### اختبار سريع

```bash
# قاعدة البوت
set -a
. /root/.mizaj-db.env
set +a
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" \
  -c "select current_database(), current_user;"

# قاعدة التطبيق
set -a
. /etc/mizaj/api.env
set +a
psql "$DATABASE_URL" -c "select current_database(), count(*) from businesses;"
```

---

## 5. التحقق من الحالة

```bash
# الذاكرة والـ swap
free -h
swapon --show
zramctl

# PostgreSQL
pg_lsclusters
pg_isready -h 127.0.0.1 -p 5432
systemctl status postgresql --no-pager
ss -ltnp | grep 5432

# API
systemctl status mizaj-api --no-pager
curl -fsS http://127.0.0.1:8787/health
journalctl -u mizaj-api -n 20 --no-pager

# مساحة القرص
df -h /
```

### نتيجة متوقعة

```text
/dev/zram0  partition  7.6G  PRIO 100
/swapfile   file       4G    PRIO 10
Swap:       11Gi

16 main 5432 online postgres /var/lib/postgresql/16/main
127.0.0.1:5432 - accepting connections
```

---

## 6. الثبات بعد إعادة التشغيل

| المكوّن | الملف/الآلية |
| --- | --- |
| zram | `/etc/systemd/zram-generator.conf.d/99-mizaj.conf` + `systemd-zram-generator` |
| swap file | `/etc/fstab` |
| sysctl | `/etc/sysctl.d/99-mizaj.conf` |
| PostgreSQL | `postgresql.service` مفعّلة + `conf.d/99-mizaj.conf` |
| API | `mizaj-api.service` مفعّلة عند الإقلاع |

---

## 7. ملاحظات أمنية

- PostgreSQL يستمع على `localhost` فقط؛ لا تفتح المنفذ 5432 للخارج.
- `pg_hba.conf` يسمح بـ `scram-sha-256` للاتصالات المحلية فقط.
- دور `mizaj` لا يملك صلاحيات إدارية.
- كلمة مرور القاعدة في `/root/.mizaj-db.env` بصلاحيات `600`.
- عند الاشتباه في تسريب: دوّر كلمة المرور فورًا وحدّث ملف البيئة.
- لا تضع `DATABASE_URL` في المستودع؛ استخدم `.env` المحلي أو متغيرات بيئة الخدمة.

---

## 8. ما لم يُجهّز بعد

- نسخ احتياطي دوري (pg_dump / WAL archiving).
- مراقبة وتنبيهات (pg_stat_statements موجود، لكن لا توجد لوحة بعد).
- ضبط حدود الموارد عبر systemd أو cgroups عند الحاجة.
- CI/CD آلي لبناء واختبار ونشر التطبيق.
- رفع الصور وتخزينها (الصور حاليًا روابط تلغرام فقط).
