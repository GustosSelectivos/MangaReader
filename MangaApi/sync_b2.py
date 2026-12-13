"""Sincroniza el bucket Backblaze B2 (covers/ y chapters/) hacia PostgreSQL."""

import asyncio
from collections import defaultdict
from decimal import Decimal, InvalidOperation

from slugify import slugify
from sqlalchemy import select

from core.config import settings
from core.database import AsyncSessionLocal
from domains.catalog.models import Autor, Demografia, Estado
from domains.chapters.models import Chapter
from domains.mangas.models import Manga, MangaCover
from infrastructure.b2_client import _get_s3_client

IMAGE_EXTS = (".webp", ".jpg", ".jpeg", ".png", ".gif", ".avif")


async def _get_or_create_defaults(db):
    estado = (await db.execute(select(Estado).limit(1))).scalar_one_or_none()
    if not estado:
        estado = Estado(descripcion="En Emisión", vigente=True)
        db.add(estado)

    demo = (await db.execute(select(Demografia).limit(1))).scalar_one_or_none()
    if not demo:
        demo = Demografia(descripcion="Shonen", color="#2563eb", vigente=True)
        db.add(demo)

    autor = (await db.execute(select(Autor).limit(1))).scalar_one_or_none()
    if not autor:
        autor = Autor(nombre="Desconocido", vigente=True)
        db.add(autor)

    await db.flush()
    return estado.id, demo.id, autor.id


async def _scan_bucket():
    covers: dict[str, list[str]] = defaultdict(list)
    chapters: dict[str, dict[Decimal, list[str]]] = defaultdict(lambda: defaultdict(list))

    async with _get_s3_client() as s3:
        paginator = s3.get_paginator("list_objects_v2")
        async for page in paginator.paginate(Bucket=settings.B2_BUCKET_NAME):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                low = key.lower()
                if not low.endswith(IMAGE_EXTS):
                    continue
                parts = key.split("/")
                if len(parts) == 3 and parts[0] == "covers":
                    covers[parts[1]].append(key)
                elif len(parts) == 4 and parts[0] == "chapters":
                    try:
                        num = Decimal(parts[2])
                    except InvalidOperation:
                        continue
                    chapters[parts[1]][num].append(key)

    return covers, chapters


async def main():
    covers, chapters = await _scan_bucket()
    codes = sorted(set(covers) | set(chapters))
    print(f"Series encontradas en B2: {len(codes)}")

    created_m = created_cv = created_ch = 0
    async with AsyncSessionLocal() as db:
        estado_id, demo_id, autor_id = await _get_or_create_defaults(db)

        for code in codes:
            manga = (
                await db.execute(select(Manga).where(Manga.codigo == code))
            ).scalar_one_or_none()

            if not manga:
                manga = Manga(
                    codigo=code,
                    titulo=code,
                    slug=slugify(code) or code.lower(),
                    estado_id=estado_id,
                    demografia_id=demo_id,
                    autor_id=autor_id,
                )
                db.add(manga)
                await db.flush()
                created_m += 1

            if covers.get(code):
                has_cover = (
                    await db.execute(
                        select(MangaCover.id).where(
                            MangaCover.manga_id == manga.id, MangaCover.vigente == True  # noqa: E712
                        )
                    )
                ).scalar_one_or_none()
                if not has_cover:
                    key = sorted(covers[code])[0]
                    url = f"{settings.CDN_COVER_BASE}/file/{settings.B2_BUCKET_NAME}/{key}"
                    db.add(MangaCover(manga_id=manga.id, url_imagen=url, tipo_cover="main", vigente=True))
                    created_cv += 1

            existing_nums = set(
                (
                    await db.execute(
                        select(Chapter.capitulo_numero).where(Chapter.manga_id == manga.id)
                    )
                ).scalars().all()
            )
            for num, keys in sorted(chapters.get(code, {}).items()):
                if num in existing_nums:
                    continue
                urls = [
                    f"{settings.CDN_CHAPTER_BASE}/file/{settings.B2_BUCKET_NAME}/{k}"
                    for k in sorted(keys)
                ]
                db.add(Chapter(manga_id=manga.id, capitulo_numero=num, pages={"images": urls}))
                created_ch += 1

        await db.commit()

    print(f"Listo -> Mangas: +{created_m}, Covers: +{created_cv}, Capítulos: +{created_ch}")


if __name__ == "__main__":
    asyncio.run(main())
