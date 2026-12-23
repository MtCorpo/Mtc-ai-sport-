import React, { useState } from 'react';
import { Heart, Play, Plus, Trash2, Youtube } from 'lucide-react';
import { deleteUserDoc, saveYouTubePlaylist } from '../services/firestoreService';
import type { UserProfile, YouTubePlaylist, YouTubeVideoItem } from '../types';

interface YouTubeViewProps {
  profile: UserProfile;
  playlists: YouTubePlaylist[];
}

function extractYouTubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
    if (embedIdx >= 0 && parts[embedIdx + 1]) {
      return parts[embedIdx + 1].slice(0, 11);
    }
  } catch {
    return null;
  }
  return null;
}

export const YouTubeView: React.FC<YouTubeViewProps> = ({ profile, playlists }) => {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(playlists[0]?.id || '');
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoItem | null>(playlists[0]?.videos[0] || null);

  // Create Playlist Form
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistCategory, setNewPlaylistCategory] = useState<YouTubePlaylist['category']>('trening');

  // Add Video Form
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [videoChannel, setVideoChannel] = useState('');
  const [videoError, setVideoError] = useState<string | null>(null);

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    await saveYouTubePlaylist(profile.uid, {
      name: newPlaylistName.trim(),
      category: newPlaylistCategory,
      videos: [],
    });
    setNewPlaylistName('');
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlaylist) return;
    setVideoError(null);
    const ytId = extractYouTubeId(videoUrl);
    if (!ytId) {
      setVideoError('Podaj poprawny link YouTube (np. https://www.youtube.com/watch?v=...) lub 11-znakowe ID filmu.');
      return;
    }

    const newVid: YouTubeVideoItem = {
      id: `vid_${Date.now()}`,
      youtubeId: ytId,
      title: videoTitle.trim() || `Film treningowy (${ytId})`,
      channel: videoChannel.trim() || 'YouTube',
      duration: '—',
      favorite: false,
      addedAt: new Date().toISOString(),
    };

    await saveYouTubePlaylist(
      profile.uid,
      {
        name: activePlaylist.name,
        category: activePlaylist.category,
        videos: [newVid, ...activePlaylist.videos],
      },
      activePlaylist.id
    );
    setActiveVideo(newVid);
    setVideoUrl('');
    setVideoTitle('');
    setVideoChannel('');
  };

  const toggleFavorite = async (vidId: string) => {
    if (!activePlaylist) return;
    const updated = activePlaylist.videos.map((v) =>
      v.id === vidId ? { ...v, favorite: !v.favorite } : v
    );
    await saveYouTubePlaylist(
      profile.uid,
      { name: activePlaylist.name, category: activePlaylist.category, videos: updated },
      activePlaylist.id
    );
  };

  const removeVideo = async (vidId: string) => {
    if (!activePlaylist) return;
    const updated = activePlaylist.videos.filter((v) => v.id !== vidId);
    await saveYouTubePlaylist(
      profile.uid,
      { name: activePlaylist.name, category: activePlaylist.category, videos: updated },
      activePlaylist.id
    );
    if (activeVideo?.id === vidId) {
      setActiveVideo(updated[0] || null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">YouTube Treningowy</h1>
          <p className="text-sm text-[#5E6C82]">
            Osobiste playlisty treningowe przypisane wyłącznie do Twojego konta MK AI SPORT.
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Playlists Sidebar & Creation */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleCreatePlaylist}
            className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
          >
            <h2 className="font-display text-base font-bold text-[#0B162C]">Utwórz nową playlistę</h2>
            <input
              type="text"
              required
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Nazwa playlisty (np. Mobilność poranna)"
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
            <div className="flex gap-2">
              <select
                value={newPlaylistCategory}
                onChange={(e) => setNewPlaylistCategory(e.target.value as YouTubePlaylist['category'])}
                className="flex-1 rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              >
                <option value="trening">Trening</option>
                <option value="regeneracja">Regeneracja</option>
                <option value="motywacja">Motywacja</option>
                <option value="własna">Własna</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Utwórz</span>
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <h2 className="font-display text-base font-bold text-[#0B162C]">Twoje playlisty ({playlists.length})</h2>
            <div className="space-y-2">
              {playlists.map((pl) => {
                const isSelected = activePlaylist?.id === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition-colors ${
                      isSelected
                        ? 'bg-[#E9EEF5] border-[#0F2E5C]'
                        : 'bg-[#F2F4F8] border-[#C9D1DC] hover:border-[#B8C4D4]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaylistId(pl.id);
                        setActiveVideo(pl.videos[0] || null);
                      }}
                      className="flex-1 text-left min-w-0 cursor-pointer"
                    >
                      <p className={`text-sm font-semibold truncate ${isSelected ? 'text-[#091D3A]' : 'text-[#0B162C]'}`}>
                        {pl.name}
                      </p>
                      <p className="text-xs text-[#5E6C82]">
                        {pl.category} · {pl.videos.length} filmów
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteUserDoc(profile.uid, 'playlists', pl.id)}
                      className="p-2 text-[#8B97AA] hover:text-[#DC2626] rounded-lg hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                      aria-label="Usuń playlistę"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Embedded Player + Add Video + Video List */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-[#C9D1DC] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            {activeVideo ? (
              <div>
                <div className="aspect-video bg-[#08172E]">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}`}
                    title={activeVideo.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
                <div className="p-4 flex items-center justify-between gap-4 border-t border-[#D8DFE8]">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0B162C]">{activeVideo.title}</h3>
                    <p className="text-xs text-[#5E6C82]">{activeVideo.channel}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="aspect-video flex flex-col items-center justify-center p-8 text-center space-y-2 bg-[#F2F4F8]">
                <Youtube className="w-10 h-10 text-[#0F2E5C]/70" />
                <p className="text-sm text-[#5E6C82]">Wybierz film z playlisty lub dodaj nowy link YouTube poniżej.</p>
              </div>
            )}
          </div>

          {activePlaylist && (
            <>
              <form
                onSubmit={handleAddVideo}
                className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
              >
                <h3 className="text-sm font-bold text-[#0B162C]">
                  Dodaj film do playlisty: {activePlaylist.name}
                </h3>
                {videoError && (
                  <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {videoError}
                  </p>
                )}
                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="Link YouTube lub ID filmu"
                    className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={videoTitle}
                    onChange={(e) => setVideoTitle(e.target.value)}
                    placeholder="Własny tytuł (opcjonalnie)"
                    className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={videoChannel}
                      onChange={(e) => setVideoChannel(e.target.value)}
                      placeholder="Kanał"
                      className="flex-1 rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer"
                    >
                      Dodaj
                    </button>
                  </div>
                </div>
              </form>

              <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
                <h3 className="text-sm font-bold text-[#0B162C]">Materiały w playliście</h3>
                {activePlaylist.videos.length > 0 ? (
                  <div className="divide-y divide-[#D8DFE8]">
                    {activePlaylist.videos.map((vid) => (
                      <div key={vid.id} className="py-3 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveVideo(vid)}
                          className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer group"
                        >
                          <Play className="w-4 h-4 text-[#0F2E5C] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#0B162C] group-hover:text-[#091D3A] truncate">
                              {vid.title}
                            </p>
                            <p className="text-xs text-[#5E6C82]">{vid.channel}</p>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFavorite(vid.id)}
                            className={`p-2 rounded-lg transition-colors cursor-pointer ${
                              vid.favorite
                                ? 'text-[#0F2E5C] bg-[#E9EEF5]'
                                : 'text-[#8B97AA] hover:text-[#0F2E5C] hover:bg-[#F2F4F8]'
                            }`}
                            aria-label="Ulubione"
                          >
                            <Heart className="w-4 h-4" fill={vid.favorite ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeVideo(vid.id)}
                            className="p-2 rounded-lg text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                            aria-label="Usuń film"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#5E6C82] py-3">Ta playlista jest pusta.</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
