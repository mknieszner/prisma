import { Component, ElementRef, HostListener, ViewChild, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Picture, PhotoEdit, frames, adjustments, origins } from './media';
import {
  LucideAngularModule,
  Paperclip,
  Images,
  ImagePlus,
  Crop,
  Eye,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Settings,
  Download,
  Check,
  Pencil,
  Play,
  Pause,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  Captions,
  ArrowUp,
  Sparkles,
  Palette,
  ListPlus,
  AudioLines,
  ArrowRight,
  Mic2,
  X,
  FolderOpen,
  Trash2,
  CheckCircle2,
  LoaderCircle,
  MonitorPlay,
  MessageCircle,
  Square,
  Brain,
  Link2,
  Presentation,
  Layers,
  CirclePlay,
  PencilLine,
} from 'lucide-angular';

type Chapter = { title: string; narration: string; seconds: number; image: string };
type Deck = {
  title: string;
  chapters: Chapter[];
  html: string;
  css: string;
  js: string;
  assets: Record<string, string>;
  accent: string;
};
type Timeline = {
  deck: Deck;
  clips: { url: string; duration: number; continuations?: { url: string; start: number }[] }[];
};
type Version = { rev: number; label: string; time: number };
type Project = {
  id: string;
  rev: number;
  deck: Deck;
  versions: Version[];
  messages: { author: string; body: string; rev: number; pictures: string[] }[];
};
type View = { project: Project; timeline: Timeline; images: Picture[] };
type Summary = { id: string; title: string; rev: number; time: number };
type Model = { id: string; name: string; efforts: string[]; vision?: boolean };
type Player = {
  index: number;
  playing: boolean;
  total: number;
  position: number;
  muted: boolean;
  captions: boolean;
  speed: number;
};
const icons = {
  Paperclip,
  Images,
  ImagePlus,
  Crop,
  Eye,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Settings,
  Download,
  Check,
  Pencil,
  Play,
  Pause,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  Captions,
  ArrowUp,
  Sparkles,
  Palette,
  ListPlus,
  AudioLines,
  ArrowRight,
  Mic2,
  X,
  FolderOpen,
  Trash2,
  CheckCircle2,
  LoaderCircle,
  MonitorPlay,
  MessageCircle,
  Square,
  Brain,
  Link2,
  Presentation,
  Layers,
  CirclePlay,
  PencilLine,
};

@Component({
  selector: 'studio-root',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './studio.html',
})
class Studio {
  @ViewChild('frame') frame?: ElementRef<HTMLIFrameElement>;
  @ViewChild('box') box?: ElementRef<HTMLElement>;
  @ViewChild('chat') chat?: ElementRef<HTMLElement>;
  @ViewChild('strip') strip?: ElementRef<HTMLElement>;
  @ViewChild('prompt') prompt?: ElementRef<HTMLTextAreaElement>;
  project?: Project;
  timeline?: Timeline;
  projects: Summary[] = [];
  removing?: Summary;
  ready = false;
  models: Model[] = [];
  model = '';
  generator = '';
  gallery: Picture[] = [];
  photo?: Picture;
  editor!: PhotoEdit;
  queue: string[] = [];
  pendingImages: string[] = [];
  incoming: string[] = [];
  newFiles: File[] = [];
  uploading = false;
  frames = frames;
  origins = origins;
  adjustments = adjustments;
  formats = 'image/jpeg,image/png,image/webp';
  effort = '';
  token = '';
  voice = false;
  player: Player = { index: 0, playing: false, position: 0, total: 0, speed: 1, muted: false, captions: false };
  modal = '';
  menu = '';
  msg = '';
  problem = '';
  note = '';
  busy = '';
  partial = '';
  pending = '';
  job = '';
  loading = false;
  full = false;
  mobileChat = false;
  rev = 0;
  index = 0;
  title = '';
  newPrompt = '';
  draft!: Chapter;
  private loadNumber = 0;
  private review = '';
  private mediaCache = new Map<string, Promise<string>>();
  add = false;
  configuringNew = false;
  timer?: number;
  colors = [
    ['Mięta', '#65f3ca'],
    ['Morela', '#ffaf54'],
    ['Lila', '#aa98ff'],
    ['Błękit', '#5ec8ff'],
    ['Róż', '#fb86bf'],
  ];
  effortNames: Record<string, string> = {
    low: 'Niskie',
    medium: 'Średnie',
    high: 'Wysokie',
    xhigh: 'Bardzo wysokie',
    minimal: 'Minimalne',
    max: 'Maksymalne',
  };
  get selected() {
    return this.models.find((m) => m.id === this.model);
  }
  get deck() {
    return this.timeline!.deck;
  }
  get chapter() {
    return this.deck.chapters[this.index] || this.deck.chapters[0];
  }
  get past() {
    return this.rev !== this.project?.rev;
  }
  get count() {
    return this.deck.chapters.length;
  }
  get duration() {
    return this.timeline!.clips.reduce((sum, c) => sum + c.duration, 0);
  }
  get zip() {
    return '/api/projects/' + this.project!.id + '/' + this.rev + '/zip';
  }
  ids(deck: Deck) {
    return [...new Set([...Object.values(deck.assets), ...deck.chapters.map((c) => c.image).filter(Boolean)])];
  }
  get hasOriginals() {
    return this.ids(this.deck).some((id) => this.gallery.some((pic) => pic.id === id && pic.origin === 'upload'));
  }
  get missingAudio() {
    return this.timeline!.clips.some((c, i) => !c.url && this.deck.chapters[i].narration);
  }
  get changed() {
    return !!this.job || this.uploading;
  }
  enter(e: KeyboardEvent) {
    if (!e.shiftKey && !e.isComposing) {
      e.preventDefault();
      this.send();
    }
  }
  clock(n: number) {
    return Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
  }
  date(n: number) {
    return new Date(n).toLocaleString('pl-PL', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  say(s: string) {
    this.note = s;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (this.note = ''), 3600);
  }
  error(e: unknown) {
    this.problem = e instanceof Error ? e.message : 'Spróbuj ponownie.';
  }
  async api(path: string, body?: object, method = body ? 'POST' : 'GET') {
    const res = await fetch('/api/' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json', 'X-Prisma': '1' } : { 'X-Prisma': '1' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw Error(data?.message || 'Nie można otworzyć danych. Spróbuj ponownie.');
    return data;
  }
  async ngOnInit() {
    try {
      const [settings, projects] = await Promise.all([this.api('settings'), this.api('projects')]);
      this.voice = settings.voice;
      this.models = settings.models;
      this.generator = settings.generator;
      this.projects = projects;
      if (this.models.length)
        this.choose(this.models.find((m) => m.id === localStorage.getItem('model'))?.id || '');
      const saved = this.projects.find((p) => p.id === localStorage.getItem('project')) || this.projects[0];
      if (saved) await this.open(saved.id);
      else localStorage.removeItem('project');
      this.ready = true;
    } catch (e) {
      this.error(e);
    }
  }
  async open(id: string) {
    if (this.loading) return;
    this.loading = true;
    try {
      const view = await this.api('projects/' + id);
      this.loading = false;
      this.resetConversation();
      this.close();
      this.apply(view, 0);
      localStorage.setItem('project', id);
    } catch (e) {
      this.error(e);
    } finally {
      this.loading = false;
    }
  }
  private resetConversation() {
    this.loadNumber++;
    this.mediaCache.clear();
    this.gallery = [];
    this.photo = undefined;
    this.queue = [];
    this.msg = '';
  }
  async deleteProject(p: Summary) {
    if (this.loading || this.changed || p !== this.removing) return;
    this.loading = true;
    this.problem = '';
    try {
      this.projects = await this.api('projects/' + p.id + '?rev=' + p.rev, undefined, 'DELETE');
      this.loading = false;
      this.removing = undefined;
      if (localStorage.getItem('project') === p.id) localStorage.removeItem('project');
      if (this.project?.id === p.id) {
        this.close();
        this.resetConversation();
        this.project = undefined;
        this.timeline = undefined;
        this.newPrompt = '';
        this.newFiles = [];
        this.title = '';
        this.mobileChat = false;
        document.title = 'Prisma · Studio prezentacji';
        if (this.projects.length) await this.open(this.projects[0].id);
      } else {
        this.modal = 'projects';
      }
      if (!this.problem) this.say('Usunięto prezentację');
    } catch (e) {
      this.error(e);
    } finally {
      this.loading = false;
    }
  }
  apply(view: View, start: number) {
    this.project = view.project;
    this.gallery = view.images;
    this.rev = this.project.rev;
    this.show(view.timeline, start);
    this.scrollChat();
    document.title = this.deck.title + ' · Prisma';
  }
  show(t: Timeline, start = 0, key = '') {
    this.timeline = t;
    this.index = Math.min(t.deck.chapters.length - 1, Math.max(0, start));
    this.review = key;
    this.sendFrame();
    this.scrollThumb();
  }
  async loadImage(id: string) {
    const res = await fetch(this.url(id));
    if (!res.ok) throw Error('Nie można pobrać obrazu.');
    const blob = await res.blob();
    return new Promise<string>((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => fail(Error('Nie udało się odczytać obrazu.'));
      r.readAsDataURL(blob);
    });
  }
  async sendFrame() {
    if (!this.timeline) return;
    const seq = ++this.loadNumber,
      key = this.review;
    const ids = this.ids(this.deck);
    for (const id of this.mediaCache.keys()) if (!ids.includes(id)) this.mediaCache.delete(id);
    try {
      const media: Record<string, string> = {};
      await Promise.all(
        ids.map(async (id) => {
          if (!this.mediaCache.has(id)) this.mediaCache.set(id, this.loadImage(id));
          media[id] = await this.mediaCache.get(id)!;
        }),
      );
      if (seq !== this.loadNumber) return;
      this.frame?.nativeElement.contentWindow?.postMessage(
        { type: 'load', data: { ...this.timeline, media }, start: this.index, key },
        '*',
      );
    } catch (e) {
      if (seq !== this.loadNumber) return;
      this.mediaCache.clear();
      if (key) this.verify(key, 'Nie można odczytać materiałów projektu.');
      else this.error(e);
    }
  }
  verify(key: string, error: string) {
    if (key && key === this.review) {
      this.review = '';
      this.api('preview/' + key, { error }).catch((e) => this.error(e));
    }
  }
  cmd(type: string, value?: number) {
    this.menu = '';
    this.frame?.nativeElement.contentWindow?.postMessage({ type, value }, '*');
  }
  go(i: number) {
    this.cmd('chapter', i);
  }
  scrollThumb() {
    setTimeout(
      () =>
        this.strip?.nativeElement
          .querySelector('.active')
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }),
      30,
    );
  }
  scrollChat() {
    setTimeout(() => {
      const n = this.chat?.nativeElement;
      if (n) n.scrollTop = n.scrollHeight;
    }, 20);
  }
  @HostListener('window:message', ['$event']) received(e: MessageEvent) {
    if (!this.project || !this.frame || e.source !== this.frame.nativeElement.contentWindow) return;
    if (e.data?.type === 'review') {
      if (e.data.key) this.verify(e.data.key, e.data.error);
      else if (e.data.error && !this.changed)
        this.problem = 'Animacja nie działa poprawnie. Wróć do poprzedniej wersji lub poproś o poprawkę w czacie.';
    }
    if (e.data?.type === 'state') {
      this.player = e.data;
      if (this.player.index !== this.index) {
        this.index = this.player.index;
        this.scrollThumb();
      }
    }
    if (e.data?.type === 'audioError') this.say('Nie udało się odtworzyć nagrania. Włącz napisy.');
  }
  @HostListener('document:fullscreenchange') mode() {
    this.full = !!document.fullscreenElement;
  }
  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else this.box?.nativeElement.requestFullscreen();
  }
  @HostListener('document:keydown', ['$event']) key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (this.menu) this.menu = '';
      else this.close();
      return;
    }
    if (
      this.modal ||
      this.menu ||
      (e.target as Element)?.closest('textarea,input,button,select,[contenteditable]')
    )
      return;
    const cmd = (
      { Space: 'play', ArrowLeft: 'back', ArrowRight: 'next', KeyM: 'volume', KeyC: 'cc' } as Record<
        string,
        string
      >
    )[e.code];
    if (cmd) {
      e.preventDefault();
      this.cmd(cmd);
    }
  }
  @HostListener('document:click', ['$event']) outside(e: MouseEvent) {
    if (!(e.target as Element)?.closest('.pop')) this.menu = '';
  }
  toggle(name: string) {
    this.menu = this.menu === name ? '' : name;
  }
  close() {
    if (this.loading || this.uploading) return;
    if (this.removing) {
      const id = this.removing.id;
      this.removing = undefined;
      this.modal = 'projects';
      this.problem = '';
      setTimeout(() => document.getElementById('delete-' + id)?.focus());
      return;
    }
    this.modal = this.configuringNew && this.modal === 'settings' ? 'new' : '';
    this.configuringNew = false;
    this.menu = '';
    this.problem = '';
    this.token = '';
  }
  async dialog(name: string) {
    this.cmd('pause');
    this.problem = '';
    this.note = '';
    this.modal = name;
    if (name === 'projects') {
      this.loading = true;
      try {
        this.projects = await this.api('projects');
      } catch (e) {
        this.projects = [];
        this.error(e);
      } finally {
        this.loading = false;
      }
    }
    if (name === 'rename') this.title = this.deck.title;
    if (name === 'new') {
      this.title = '';
      this.newPrompt = '';
      this.newFiles = [];
    }
    setTimeout(() => document.querySelector<HTMLElement>('.dialog [autofocus]')?.focus());
  }
  async create(demo = false) {
    if (this.loading) return;
    if (!demo && this.newFiles.length && this.newPrompt.trim() && this.selected?.vision === false) {
      this.problem = 'Do prezentacji z obrazami wybierz model obsługujący ich analizę.';
      return;
    }
    this.loading = true;
    try {
      const p = await this.api('projects', { title: this.title.trim(), demo });
      this.loading = false;
      await this.open(p.id);
      if (this.project?.id !== p.id) return;
      if (!demo && this.newFiles.length) {
        const files = this.newFiles;
        this.newFiles = [];
        this.msg = this.newPrompt;
        if (!(await this.upload(files, true))) return;
      }
      if (!demo && this.newPrompt.trim() && this.model) {
        this.msg = 'Utwórz prezentację „' + p.deck.title + '”. ' + this.newPrompt;
        await this.send();
      }
    } catch (e) {
      this.error(e);
    } finally {
      this.loading = false;
    }
  }
  choose(id: string) {
    this.model = id;
    localStorage.setItem('model', id);
    this.menu = '';
    const saved = localStorage.getItem('effort') || '';
    this.effort = this.selected?.efforts.includes(saved) ? saved : '';
  }
  reasoning(v: string) {
    this.effort = v;
    localStorage.setItem('effort', v);
    this.menu = '';
  }
  async connect(login: boolean) {
    this.problem = '';
    this.loading = true;
    try {
      this.models = await this.api('connect', { token: login ? '' : this.token });
      this.generator = (await this.api('settings')).generator;
      this.choose(this.models.find((m) => m.id === localStorage.getItem('model'))?.id || this.models[0].id);
      this.say('Połączono z GitHub Copilot');
    } catch (e) {
      this.error(e);
    } finally {
      this.loading = false;
      this.token = '';
    }
  }
  async disconnect() {
    try {
      await this.api('disconnect', {});
      this.models = [];
      this.generator = '';
      this.choose('');
      this.say('Włączono tryb lokalny');
    } catch (e) {
      this.error(e);
    }
  }
  async history(rev: number) {
    if (!this.project) return;
    this.cmd('pause');
    try {
      const t = await this.api('projects/' + this.project.id + '/' + rev);
      this.rev = rev;
      this.close();
      this.show(t);
    } catch (e) {
      this.error(e);
    }
  }
  playFromStart() {
    this.cmd('pause');
    this.go(0);
    this.cmd('play');
    this.mobileChat = false;
  }
  countLabel(n: number) {
    return n === 1
      ? '1 scena'
      : n + (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? ' sceny' : ' scen');
  }
  startOf(i: number) {
    return this.timeline!.clips.slice(0, i).reduce((a, c) => a + c.duration, 0);
  }
  part(i: number) {
    return i < this.index
      ? 100
      : i > this.index
        ? 0
        : Math.min(
            100,
            Math.max(0, ((this.player.position - this.startOf(i)) / this.timeline!.clips[i].duration) * 100),
          );
  }
  edit(add = false) {
    this.add = add;
    this.draft = add ? { title: '', narration: '', seconds: 6, image: '' } : structuredClone(this.chapter);
    this.dialog('edit');
  }
  setInfo(key: 'accent' | 'title', value: string) {
    this.change({
      deck: { ...this.deck, [key]: value },
      label: key === 'title' ? 'Zmiana nazwy' : 'Kolor akcentu',
    });
  }
  saveChapter() {
    if (!this.draft.title.trim()) return;
    if (!Number.isFinite(this.draft.seconds) || this.draft.seconds < 0) {
      this.problem = 'Sprawdź czas sceny.';
      return;
    }
    const d = structuredClone(this.deck),
      i = this.index + (this.add ? 1 : 0);
    d.chapters.splice(i, this.add ? 0 : 1, this.draft);
    this.change({ deck: d, label: (this.add ? 'Dodano scenę ' : 'Edycja sceny ') + (i + 1) }, i);
  }
  addClosing() {
    this.add = true;
    this.draft = { title: 'Pytania i dyskusja', image: '', narration: 'Jakie macie pytania?', seconds: 6 };
    this.dialog('edit');
  }
  removeChapter() {
    if (this.count <= 1) return;
    const d = structuredClone(this.deck);
    d.chapters.splice(this.index, 1);
    this.change({ deck: d, label: 'Usunięcie sceny ' + (this.index + 1) });
  }
  url(id: string, thumb = false) {
    return '/api/projects/' + this.project!.id + '/images/' + id + (thumb ? '?thumb=true' : '');
  }
  library(id?: string) {
    this.photo = this.gallery.find((p) => p.id === (id || this.chapter.image)) || this.gallery[0];
    this.dialog('images');
  }
  attach(id: string) {
    if (!this.queue.includes(id)) {
      if (this.queue.length >= 6) {
        this.problem = 'Do jednej wiadomości możesz dołączyć 6 obrazów.';
        return;
      }
      this.queue.push(id);
    }
    this.close();
    this.mobileChat = true;
    setTimeout(() => this.prompt?.nativeElement.focus());
  }
  insert(pic: Picture) {
    const d = structuredClone(this.deck);
    d.chapters[this.index].image = pic.id;
    this.mobileChat = false;
    this.change({ deck: d, label: 'Pełny kadr w scenie ' + (this.index + 1) });
  }
  editPhoto(pic: Picture) {
    this.editor = new PhotoEdit(pic);
    this.dialog('photo');
  }
  async savePhoto() {
    if (this.loading || !this.project) return;
    this.loading = true;
    this.problem = '';
    try {
      const pic = await this.api(
        'projects/' + this.project.id + '/images/' + this.editor.source.id + '/edit',
        this.editor.options,
      );
      this.gallery.unshift(pic);
      this.library(pic.id);
    } catch (e) {
      this.error(e);
    } finally {
      this.loading = false;
    }
  }
  pick(input: HTMLInputElement, destination: 'new' | 'chat' | 'library') {
    const files = Array.from(input.files || []);
    input.value = '';
    if (destination === 'new') {
      this.problem = '';
      if (this.validate(files, this.newFiles.length)) this.newFiles.push(...files);
    } else this.upload(files, destination === 'chat');
  }
  validate(files: File[], count?: number) {
    if (count !== undefined && count + files.length > 6)
      this.problem = 'Do jednej wiadomości możesz dołączyć 6 obrazów.';
    else if (files.some((f) => f.size > 12 * 1024 * 1024)) this.problem = 'Wybierz pliki do 12 MB każdy.';
    else if (files.some((f) => !this.formats.split(',').includes(f.type) && !/\.(png|jpe?g|webp)$/i.test(f.name)))
      this.problem = 'Wybierz obrazy JPG, PNG lub WebP.';
    return !this.problem;
  }
  async upload(files: File[], attach: boolean) {
    if (this.changed || !this.project || !files.length || this.past) return false;
    this.problem = '';
    if (!this.validate(files, attach ? this.queue.length : undefined)) return false;
    this.uploading = true;
    try {
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        const response = await fetch('/api/projects/' + this.project.id + '/images', {
          method: 'POST',
          headers: { 'X-Prisma': '1' },
          body: form,
        });
        const pic = await response.json().catch(() => null);
        if (!response.ok || !pic)
          throw Error(pic?.message || 'Nie udało się dodać obrazu. Wybierz JPG, PNG lub WebP do 12 MB.');
        this.gallery.unshift(pic);
        if (attach) this.queue.push(pic.id);
        else this.photo = pic;
      }
      if (attach) setTimeout(() => this.prompt?.nativeElement.focus());
      return true;
    } catch (e) {
      this.error(e);
      return false;
    } finally {
      this.uploading = false;
    }
  }
  transfer(e: ClipboardEvent | DragEvent, attach = true) {
    const data = e instanceof ClipboardEvent ? e.clipboardData : e.dataTransfer;
    if (e instanceof DragEvent || data?.files.length) e.preventDefault();
    if (data?.files.length) this.upload(Array.from(data.files), attach);
  }
  async send(text = this.msg) {
    if (!text.trim() || this.changed || this.past) return;
    const attachments = text === this.msg ? [...this.queue] : [];
    if (attachments.length && this.selected?.vision === false) {
      this.problem = 'Wybierz model z ikoną oka, aby odczytać obrazy.';
      return;
    }
    this.pendingImages = attachments;
    this.incoming = [];
    this.msg = '';
    this.pending = text.trim();
    await this.change(
      {
        turn: {
          prompt: this.pending,
          index: this.index,
          model: this.model,
          effort: this.effort,
          attachments,
        },
      },
      this.index,
    );
  }
  async cancel() {
    if (!this.job) return;
    try {
      await this.api('cancel/' + this.job, {});
    } catch (e) {
      this.error(e);
    }
  }
  async change(body: any, index = this.index) {
    if (this.changed || !this.project || !this.timeline) return;
    const editing = this.modal === 'edit';
    this.close();
    this.cmd('pause');
    const start = this.index,
      prev = this.timeline,
      rev = this.rev;
    this.job = crypto.randomUUID();
    this.busy = 'Zapisuję zmiany…';
    this.partial = '';
    this.scrollChat();
    let done = false;
    try {
      const response = await fetch('/api/projects/' + this.project.id + '/changes/' + this.job, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Prisma': '1' },
        body: JSON.stringify({ ...body, checkPreview: true, base: this.project.rev }),
      });
      if (!response.ok || !response.body) {
        const error = await response.json().catch(() => null);
        throw Error(error?.message || 'Nie można zapisać zmiany. Sprawdź treść sceny.');
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '';
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buf += chunk.value;
        const blocks = buf.split(/\r?\n\r?\n/);
        buf = blocks.pop()!;
        for (const block of blocks) {
          if (!block.startsWith('data:')) continue;
          const { type, value: v } = JSON.parse(block.slice(5));
          if (type === 'problem') throw Error(v);
          if (type === 'status') this.busy = v;
          if (type === 'image') {
            this.gallery.unshift(v);
            this.incoming.push(v.id);
            this.scrollChat();
          }
          if (type === 'delta') {
            this.partial += v;
            this.scrollChat();
          }
          if (type === 'trial') {
            this.busy = 'Sprawdzam animację…';
            this.show(
              {
                deck: v.deck,
                clips: v.deck.chapters.map((c: Chapter) => ({
                  url: '',
                  duration: c.seconds || Math.max(6, c.narration.length / 13),
                })),
              },
              index,
              v.key,
            );
          }
          if (type === 'preview') {
            if (body.turn && v.chapters.length > prev.deck.chapters.length) {
              index = prev.deck.chapters.findIndex((s, i) => s.title !== v.chapters[i].title);
              if (index < 0) index = prev.deck.chapters.length;
            }
            if (body.turn && v.chapters.length === prev.deck.chapters.length) {
              const edits = prev.deck.chapters.map((s, i) => JSON.stringify(s) !== JSON.stringify(v.chapters[i]));
              if (edits.filter(Boolean).length === 1) index = edits.indexOf(true);
            }
            this.show({ deck: v, clips: v.chapters.map(() => ({ url: '', duration: 6 })) }, index);
          }
          if (type === 'done') {
            done = true;
            if (body.turn) this.queue = [];
            this.apply(v, index);
            if (!body.turn) this.say('Zapisano zmiany');
          }
        }
      }
      if (!done) this.say('Zatrzymano');
    } catch (e) {
      this.error(e);
    } finally {
      if (!done) {
        this.msg = this.pending || this.msg;
        this.rev = rev;
        this.show(prev, start);
        if (editing) this.modal = 'edit';
      }
      this.job = '';
      this.busy = '';
      this.partial = '';
      this.pending = '';
      this.pendingImages = [];
      this.incoming = [];
      this.scrollChat();
    }
  }
}
bootstrapApplication(Studio, { providers: [importProvidersFrom(LucideAngularModule.pick(icons))] }).catch(
  console.error,
);
