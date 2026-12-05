import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { ImagePlus, Trash2, Star, Loader2 } from 'lucide-react';

const BUCKET = 'product-images';
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function ProductImages({ product, notify }) {
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  function message(text) {
    if (notify) notify(text);
    else alert(text);
  }

  async function loadImages() {
    if (!product?.id) {
      setImages([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data, error } = await supabase
      .from('product_images')
      .select('*')
      .eq('product_id', product.id)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      message('Erro ao carregar fotos: ' + error.message);
      setImages([]);
    } else {
      setImages(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadImages();
  }, [product?.id]);

  async function uploadImages(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!files.length) return;

    const invalid = files.find(file => !ALLOWED_TYPES.includes(file.type));
    if (invalid) {
      message('Formato não permitido. Use JPG, PNG ou WebP.');
      return;
    }

    const tooLarge = files.find(file => file.size > MAX_FILE_SIZE);
    if (tooLarge) {
      message('Cada imagem pode ter no máximo 50 MB.');
      return;
    }

    setUploading(true);

    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData?.user;

    if (authError || !user) {
      message('Não foi possível identificar o usuário logado. Entre novamente no sistema.');
      setUploading(false);
      return;
    }

    let nextOrder = images.length
      ? Math.max(...images.map(image => Number(image.display_order) || 0)) + 1
      : 0;

    let uploadedCount = 0;

    for (const file of files) {
      const safeName = file.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9._-]/g, '-');

      const filePath = `${user.id}/${product.id}/${Date.now()}-${Math.random().toString(36).slice(2)}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type
        });

      if (uploadError) {
        message('Erro ao enviar ' + file.name + ': ' + uploadError.message);
        continue;
      }

      const { data: publicData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(filePath);

      const { error: insertError } = await supabase
        .from('product_images')
        .insert({
          user_id: user.id,
          product_id: product.id,
          image_url: publicData.publicUrl,
          display_order: nextOrder
        });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([filePath]);
        message('A imagem foi enviada, mas não foi possível registrá-la: ' + insertError.message);
        continue;
      }

      nextOrder += 1;
      uploadedCount += 1;
    }

    await loadImages();
    setUploading(false);

    if (uploadedCount > 0) {
      message(
        uploadedCount === 1
          ? 'Foto adicionada ao produto!'
          : `${uploadedCount} fotos adicionadas ao produto!`
      );
    }
  }

  async function setMainImage(image) {
    const ordered = [image, ...images.filter(item => item.id !== image.id)];

    const updates = ordered.map((item, index) =>
      supabase.from('product_images')
        .update({ display_order: index })
        .eq('id', item.id)
        .eq('product_id', product.id)
    );

    const results = await Promise.all(updates);
    const failed = results.find(result => result.error);

    if (failed) {
      message('Não foi possível alterar a foto principal: ' + failed.error.message);
      await loadImages();
      return;
    }

    setImages(ordered.map((item, index) => ({
      ...item,
      display_order: index
    })));

    message('Foto principal atualizada!');
  }

  async function deleteImage(image) {
    if (!window.confirm('Deseja realmente excluir esta foto do produto?')) return;

    setDeletingId(image.id);

    const marker = `/${BUCKET}/`;
    const markerIndex = image.image_url.indexOf(marker);
    let objectPath = null;

    if (markerIndex >= 0) {
      try {
        objectPath = decodeURIComponent(
          image.image_url.slice(markerIndex + marker.length).split('?')[0]
        );
      } catch {
        objectPath = null;
      }
    }

    if (objectPath) {
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([objectPath]);

      if (storageError) {
        message('Erro ao excluir arquivo: ' + storageError.message);
        setDeletingId(null);
        return;
      }
    }

    const { error } = await supabase
      .from('product_images')
      .delete()
      .eq('id', image.id)
      .eq('product_id', product.id);

    if (error) {
      message('Erro ao remover registro da foto: ' + error.message);
    } else {
      message('Foto excluída!');
      await loadImages();
    }

    setDeletingId(null);
  }

  return (
    <section style={{
      marginTop: 18,
      paddingTop: 16,
      borderTop: '1px solid var(--border, #444)'
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        flexWrap: 'wrap'
      }}>
        <div>
          <strong>Fotos do produto</strong>
          <div style={{ fontSize: 12, opacity: 0.65, marginTop: 3 }}>
            {images.length} foto(s) cadastrada(s). A primeira é a foto principal.
          </div>
        </div>

        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          padding: '9px 12px',
          borderRadius: 8,
          cursor: uploading ? 'wait' : 'pointer',
          background: '#7138c8',
          color: '#fff',
          opacity: uploading ? 0.65 : 1
        }}>
          {uploading ? <Loader2 size={16} /> : <ImagePlus size={16} />}
          {uploading ? 'Enviando...' : 'Adicionar fotos'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={uploading}
            onChange={uploadImages}
            style={{ display: 'none' }}
          />
        </label>
      </div>

      {loading ? (
        <p style={{ fontSize: 13, opacity: 0.7 }}>Carregando fotos...</p>
      ) : images.length === 0 ? (
        <p style={{ fontSize: 13, opacity: 0.7 }}>
          Este produto ainda não possui fotos.
        </p>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(125px, 1fr))',
          gap: 12,
          marginTop: 14
        }}>
          {images.map((image, index) => (
            <div key={image.id} style={{
              border: '1px solid var(--border, #444)',
              borderRadius: 9,
              padding: 8,
              minWidth: 0
            }}>
              <a
                href={image.image_url}
                target="_blank"
                rel="noreferrer"
                title="Abrir imagem em tamanho completo"
              >
                <img
                  src={image.image_url}
                  alt={`Foto ${index + 1} de ${product.name}`}
                  loading="lazy"
                  style={{
                    width: '100%',
                    height: 125,
                    objectFit: 'cover',
                    borderRadius: 6,
                    display: 'block'
                  }}
                />
              </a>

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 6,
                marginTop: 8
              }}>
                <button
                  type="button"
                  onClick={() => setMainImage(image)}
                  disabled={index === 0}
                  title={index === 0 ? 'Foto principal' : 'Definir como foto principal'}
                  style={{
                    border: 0,
                    borderRadius: 6,
                    padding: 6,
                    cursor: index === 0 ? 'default' : 'pointer',
                    background: index === 0
                      ? 'rgba(113,56,200,0.18)'
                      : 'var(--card, #222)',
                    color: 'inherit',
                    opacity: index === 0 ? 1 : 0.8
                  }}
                >
                  <Star
                    size={15}
                    fill={index === 0 ? 'currentColor' : 'none'}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => deleteImage(image)}
                  disabled={deletingId === image.id}
                  title="Excluir foto"
                  style={{
                    border: 0,
                    borderRadius: 6,
                    padding: 6,
                    cursor: 'pointer',
                    background: 'var(--card, #222)',
                    color: '#e57373'
                  }}
                >
                  {deletingId === image.id
                    ? <Loader2 size={15} />
                    : <Trash2 size={15} />}
                </button>
              </div>

              {index === 0 && (
                <div style={{
                  fontSize: 11,
                  color: '#b99aff',
                  marginTop: 5
                }}>
                  Foto principal
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
