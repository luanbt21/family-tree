<script lang="ts">
  import { getLocale } from "$lib/paraglide/runtime";
  import { Button } from "$lib/components/ui/button";
  import ModeToggle from "$lib/components/mode-toggle.svelte";
  import LanguageSwitcher from "$lib/components/language-switcher.svelte";
  import { calculateKinship } from "$lib/utils/kinship";
  import {
    FolderTree,
    ArrowRight,
    Sparkles,
    Network,
    Users,
    ChevronRight,
    Search,
    BookOpen,
    Eye,
    Layers,
    Globe,
    UserPlus,
    Maximize2,
    Check,
    HeartHandshake,
  } from "@lucide/svelte";

  let { data } = $props();

  const currentLocale = $derived(getLocale());

  // Interactive Kinship Demo Database
  const demoNodes = [
    { id: "gf", firstName: "Ông Nội", lastName: "Nguyễn", gender: "MALE", birthDate: "1930-01-01" },
    { id: "f", firstName: "Bố", lastName: "Nguyễn", gender: "MALE", birthDate: "1960-01-01" },
    { id: "m", firstName: "Mẹ", lastName: "Trần", gender: "FEMALE", birthDate: "1963-01-01" },
    {
      id: "uncle_o",
      firstName: "Bác Cả",
      lastName: "Nguyễn",
      gender: "MALE",
      birthDate: "1955-01-01",
    },
    {
      id: "uncle_y",
      firstName: "Chú Út",
      lastName: "Nguyễn",
      gender: "MALE",
      birthDate: "1965-01-01",
    },
    {
      id: "aunt",
      firstName: "Cô Út",
      lastName: "Nguyễn",
      gender: "FEMALE",
      birthDate: "1962-01-01",
    },
    { id: "me", firstName: "Tôi", lastName: "Nguyễn", gender: "MALE", birthDate: "1990-01-01" },
    {
      id: "bro",
      firstName: "Em Trai",
      lastName: "Nguyễn",
      gender: "MALE",
      birthDate: "1995-01-01",
    },
    {
      id: "son",
      firstName: "Con Trai",
      lastName: "Nguyễn",
      gender: "MALE",
      birthDate: "2020-01-01",
    },
  ];

  const demoEdges = [
    { id: "e1", sourceId: "gf", targetId: "f", type: "PARENT_CHILD" },
    { id: "e2", sourceId: "gf", targetId: "uncle_o", type: "PARENT_CHILD" },
    { id: "e3", sourceId: "gf", targetId: "uncle_y", type: "PARENT_CHILD" },
    { id: "e4", sourceId: "gf", targetId: "aunt", type: "PARENT_CHILD" },
    { id: "e5", sourceId: "f", targetId: "m", type: "SPOUSE" },
    { id: "e6", sourceId: "f", targetId: "me", type: "PARENT_CHILD" },
    { id: "e7", sourceId: "f", targetId: "bro", type: "PARENT_CHILD" },
    { id: "e8", sourceId: "me", targetId: "son", type: "PARENT_CHILD" },
    { id: "e9", sourceId: "m", targetId: "me", type: "PARENT_CHILD" },
    { id: "e10", sourceId: "m", targetId: "bro", type: "PARENT_CHILD" },
  ] as any[];

  let kinshipSource = $state("me");
  let kinshipTarget = $state("uncle_o");

  const kinshipDemoResult = $derived.by(() => {
    const formattedEdges = demoEdges.map((e) => ({
      id: e.id,
      sourceId: e.sourceId,
      targetId: e.targetId,
      type: e.type,
      order: 1,
    }));
    return calculateKinship(kinshipSource, kinshipTarget, demoNodes as any[], formattedEdges);
  });

  const pathDisplayNames = $derived.by(() => {
    if (!kinshipDemoResult.path) return [];
    const names: string[] = [];
    const sourceNode = demoNodes.find((n) => n.id === kinshipSource);
    if (sourceNode) names.push(sourceNode.firstName);

    const nodeMap = new Map(demoNodes.map((n) => [n.id, n]));
    const graph = new Map<string, string[]>();
    for (const n of demoNodes) graph.set(n.id, []);
    for (const e of demoEdges) {
      graph.get(e.sourceId)!.push(e.targetId);
      graph.get(e.targetId)!.push(e.sourceId);
    }

    const queue: { curr: string; path: string[] }[] = [
      { curr: kinshipSource, path: [kinshipSource] },
    ];
    const visited = new Set<string>([kinshipSource]);
    let actualPathNodes: string[] = [];

    while (queue.length > 0) {
      const { curr, path } = queue.shift()!;
      if (curr === kinshipTarget) {
        actualPathNodes = path;
        break;
      }
      for (const neighbor of graph.get(curr) || []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push({ curr: neighbor, path: [...path, neighbor] });
        }
      }
    }

    return actualPathNodes.map((id) => nodeMap.get(id)?.firstName || id);
  });

  // Translation maps
  const t = {
    vn: {
      hero_title: "Gìn Giữ Di Sản Gia Đình Việt",
      hero_subtitle:
        "Vẽ cây gia phả trực quan thông minh, kết nối các thế hệ dòng họ và tính toán danh xưng họ hàng chính xác theo truyền thống Việt Nam.",
      start_btn: "Bắt đầu tạo cây",
      dashboard_btn: "Vào bảng điều khiển",
      demo_btn: "Trải nghiệm tính toán",
      features_title: "Tính Năng Cốt Lõi Vượt Trội",
      features_subtitle:
        "Được thiết kế tỉ mỉ để đáp ứng đầy đủ các đặc thù lưu trữ gia phả và văn hóa xưng hô của người Việt.",
      feat_lang_title: "Hỗ Trợ Đa Ngôn Ngữ",
      feat_lang_desc:
        "Giao diện song ngữ Anh - Việt giúp kết nối các thế hệ trẻ, con cháu Việt kiều sinh sống tại nước ngoài dễ dàng tiếp cận cội nguồn.",
      feat_polygamy_title: "Hỗ Trợ Nhiều Vợ / Chồng (Đa Thê)",
      feat_polygamy_desc:
        "Quản lý hoàn hảo các mối quan hệ hôn phối phức tạp, hiển thị nhiều vợ/chồng song song một cách khoa học trên cây gia phả.",
      feat_fields_title: "Trường Thông Tin Tùy Biến",
      feat_fields_desc:
        "Tự do định nghĩa các thuộc tính riêng biệt như Học vị, Quân hàm, Địa điểm an táng hay Chi ngành riêng biệt cho dòng tộc.",
      feat_expand_title: "Ẩn / Hiện & Thu Gọn Nhánh Dễ Dàng",
      feat_expand_desc:
        "Thu gọn hoặc mở rộng nhanh các nhánh tổ tiên/hậu duệ chỉ bằng một cú nhấp, giúp sơ đồ lớn luôn gọn gàng, trực quan.",
      feat_blood_title: "Lọc Quan Hệ Huyết Thống",
      feat_blood_desc:
        "Lọc nhanh để chỉ hiển thị các thành viên có quan hệ cùng dòng máu trực hệ với một người được chọn, ẩn đi những nhánh phụ.",
      feat_quick_title: "Thêm Nhanh Quan Hệ Trực Quan",
      feat_quick_desc:
        "Nút thêm nhanh quan hệ Bố, Mẹ, Vợ/Chồng, Con cái hay Anh/Chị/Em ngay tại sidebar chi tiết giúp thao tác nhanh gấp 3 lần.",
      feat_calc_title: "Thuật Toán Tính Danh Xưng Xưng Hô",
      feat_calc_desc:
        "Tự động phân tích đường đi đồ thị quan hệ để đưa ra danh xưng xưng hô tiếng Việt truyền thống chính xác nhất (Bác trưởng, Cô út, Cậu ruột...).",
      demo_sec_title: "Thuật Toán Tính Danh Xưng Họ Hàng",
      demo_sec_desc:
        "Chọn hai người bất kỳ trên cây gia phả mẫu dưới đây để xem thuật toán tự động phân tích vai vế theo truyền thống Việt Nam.",
      compare_person: "Quan hệ từ:",
      compare_to: "Đến người này:",
      calculated_term: "Danh xưng xưng hô chính xác",
      traversal_path: "Đường đi liên kết dòng tộc",
      why_us: "Tại sao chọn chúng tôi?",
      why_us_desc:
        "GiaPhảViệt được thiết kế tôn trọng văn hóa dòng tộc truyền thống kết hợp thẩm mỹ tối giản hiện đại.",
      stats_users: "Hồ sơ được tạo",
      stats_trees: "Dòng họ đăng ký",
      stats_collaboration: "Thành viên cùng biên tập",
      login: "Đăng nhập",
      register: "Đăng ký thành viên",
      self: "Bản thân",
    },
    en: {
      hero_title: "Preserve Vietnamese Family Heritage",
      hero_subtitle:
        "Draw visual family trees, connect generations, and calculate exact traditional kinship terms with clear, modern design.",
      start_btn: "Start Your Tree",
      dashboard_btn: "Go to Dashboard",
      demo_btn: "Try Calculator",
      features_title: "Key Core Features",
      features_subtitle:
        "Meticulously built to address all traditional family tree structures and custom Vietnamese naming rules.",
      feat_lang_title: "Bilingual / Multi-Language",
      feat_lang_desc:
        "Seamless English & Vietnamese switching makes it easy for younger generations and overseas Vietnamese to reconnect with their roots.",
      feat_polygamy_title: "Polygamy & Multiple Spouses",
      feat_polygamy_desc:
        "Perfect management of complex marriages, displaying multiple wives or husbands side-by-side cleanly without crossing lines.",
      feat_fields_title: "Custom Attribute Fields",
      feat_fields_desc:
        "Define custom fields unique to your lineage, such as Military Rank, academic degree, burial location, or clan branch.",
      feat_expand_title: "Easy Expand / Collapse",
      feat_expand_desc:
        "Collapse or expand entire branches (ancestors or descendants) with a single click, keeping large layouts clean.",
      feat_blood_title: "Blood Relatives Filter",
      feat_blood_desc:
        "Isolate and show only direct direct bloodline relatives or cognates of any selected person, filtering out secondary branches.",
      feat_quick_title: "Quick Add Relative Buttons",
      feat_quick_desc:
        "Instantly create Father, Mother, Spouse, Children, or Siblings right from the details sidebar, speeding up editing.",
      feat_calc_title: "Vietnamese Kinship Calculator",
      feat_calc_desc:
        "Intelligent graph algorithm automatically resolves complex paths into traditional Vietnamese relative terms (Bác ruột, Cô út...).",
      demo_sec_title: "Kinship Relation Calculator Demo",
      demo_sec_desc:
        "Pick any two members in this mock family tree and watch our graph traversal output the traditional Vietnamese kinship terms.",
      compare_person: "Compare relation from:",
      compare_to: "To target member:",
      calculated_term: "Calculated Relation Term",
      traversal_path: "Lineage connection path",
      why_us: "Why Choose GiaPhảViệt?",
      why_us_desc:
        "VietGene honors traditional values while bringing a high-contrast, clean digital experience to family record archiving.",
      stats_users: "Profiles Created",
      stats_trees: "Active Lineages",
      stats_collaboration: "Collaborative Members",
      login: "Log In",
      register: "Register",
      self: "Self",
    },
  };

  const currentT = $derived(currentLocale === "en" ? t.en : t.vn);
</script>

<div class="min-h-screen bg-background text-foreground transition-colors duration-200">
  <!-- NAVBAR -->
  <header
    class="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60"
  >
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
      <!-- Logo -->
      <a
        href="/"
        class="flex items-center gap-2 font-serif text-xl font-bold tracking-tight text-primary"
      >
        <FolderTree class="h-6 w-6 text-primary stroke-[2]" />
        <span>GiaPhảViệt</span>
      </a>

      <!-- Navigation & Controls -->
      <div class="flex items-center gap-3">
        <LanguageSwitcher />
        <ModeToggle />

        {#if data.signedIn}
          <a href="/trees">
            <Button size="sm" class="rounded-xl font-medium px-4">
              {currentT.dashboard_btn}
              <ChevronRight class="h-3.5 w-3.5 ml-1" />
            </Button>
          </a>
        {:else}
          <a href="/login" class="hidden sm:inline-block">
            <Button variant="ghost" size="sm" class="rounded-xl px-3 font-medium">
              {currentT.login}
            </Button>
          </a>
          <a href="/register">
            <Button size="sm" class="rounded-xl font-medium px-4">
              {currentT.register}
            </Button>
          </a>
        {/if}
      </div>
    </div>
  </header>

  <!-- HERO SECTION -->
  <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 md:pt-20 md:pb-24">
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
      <!-- Left Hero Text Info -->
      <div class="lg:col-span-7 space-y-6">
        <div
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 text-primary text-xs font-semibold"
        >
          <Sparkles class="h-3.5 w-3.5" />
          <span>Gia phả trực quan thông minh</span>
        </div>

        <h1
          class="font-serif text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-tight"
        >
          {currentT.hero_title}
        </h1>

        <p
          class="text-base sm:text-lg md:text-xl text-muted-foreground font-light leading-relaxed max-w-2xl"
        >
          {currentT.hero_subtitle}
        </p>

        <!-- CTA Buttons -->
        <div class="flex flex-col sm:flex-row gap-3 pt-2">
          {#if data.signedIn}
            <a href="/trees" class="w-full sm:w-auto">
              <Button size="lg" class="w-full rounded-xl px-8 py-6 font-semibold">
                {currentT.dashboard_btn}
                <ArrowRight class="h-4.5 w-4.5 ml-2 stroke-[2]" />
              </Button>
            </a>
          {:else}
            <a href="/register" class="w-full sm:w-auto">
              <Button size="lg" class="w-full rounded-xl px-8 py-6 font-semibold">
                {currentT.start_btn}
                <ArrowRight class="h-4.5 w-4.5 ml-2 stroke-[2]" />
              </Button>
            </a>
            <a href="#features-grid" class="w-full sm:w-auto">
              <Button
                size="lg"
                variant="outline"
                class="w-full rounded-xl px-8 py-6 font-semibold border-border hover:bg-muted"
              >
                {currentT.features_title}
              </Button>
            </a>
          {/if}
        </div>

        <!-- Quick Stats -->
        <div class="grid grid-cols-3 gap-6 pt-8 border-t border-border/60 max-w-md">
          <div>
            <span class="block text-2xl font-bold tracking-tight">50K+</span>
            <span class="block text-xs text-muted-foreground">{currentT.stats_users}</span>
          </div>
          <div>
            <span class="block text-2xl font-bold tracking-tight">10K+</span>
            <span class="block text-xs text-muted-foreground">{currentT.stats_trees}</span>
          </div>
          <div>
            <span class="block text-2xl font-bold tracking-tight">99.9%</span>
            <span class="block text-xs text-muted-foreground">Uptime</span>
          </div>
        </div>
      </div>

      <!-- Right Interactive Mockup (Polygamy & Visual Layout Showcase) -->
      <div class="lg:col-span-5 flex justify-center lg:justify-end">
        <div
          class="w-full max-w-[420px] rounded-3xl border border-border bg-card p-6 flex flex-col justify-between shadow-xl"
        >
          <!-- Card Header -->
          <div class="flex items-center justify-between border-b border-border/60 pb-3">
            <span
              class="text-xs font-semibold tracking-wider text-muted-foreground uppercase flex items-center gap-1.5"
            >
              <Network class="h-3.5 w-3.5 text-primary" />
              Sơ đồ hôn phối đa thê (Polygamy)
            </span>
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
          </div>

          <!-- Tree Diagram showcasing Polygamy -->
          <div class="flex-1 flex flex-col justify-center items-center relative my-8 space-y-6">
            <!-- Husband Node in Center -->
            <div class="flex flex-col items-center">
              <div
                class="px-4 py-2 rounded-xl border border-primary bg-primary/5 flex flex-col items-center min-w-[120px] shadow-sm"
              >
                <span class="text-[9px] text-primary/70 font-semibold uppercase"
                  >Husband / Chồng</span
                >
                <span class="text-xs font-bold text-primary">Nguyễn Văn A</span>
              </div>
            </div>

            <!-- Double Spouses layout side by side connected to Husband -->
            <div class="flex items-center gap-12 relative w-full justify-center">
              <!-- Spouse 1 (Left) -->
              <div class="flex flex-col items-center relative">
                <div
                  class="px-3 py-1.5 rounded-xl border border-border bg-card flex flex-col items-center min-w-[100px] shadow-sm"
                >
                  <span class="text-[9px] text-red-500 font-semibold uppercase"
                    >Spouse 1 / Bà Cả</span
                  >
                  <span class="text-xs font-bold">Lê Thị B</span>
                </div>
                <!-- Spouse line linking to center -->
                <div
                  class="absolute left-full top-1/2 w-6 border-t border-dashed border-red-400"
                ></div>
              </div>

              <!-- Spouse 2 (Right) -->
              <div class="flex flex-col items-center relative">
                <!-- Spouse line linking to center -->
                <div
                  class="absolute right-full top-1/2 w-6 border-t border-dashed border-red-400"
                ></div>
                <div
                  class="px-3 py-1.5 rounded-xl border border-border bg-card flex flex-col items-center min-w-[100px] shadow-sm"
                >
                  <span class="text-[9px] text-red-500 font-semibold uppercase"
                    >Spouse 2 / Bà Hai</span
                  >
                  <span class="text-xs font-bold">Trần Thị C</span>
                </div>
              </div>
            </div>

            <!-- Line connector down to children -->
            <div class="flex justify-between w-full px-12 relative">
              <div class="w-px h-6 bg-border absolute left-[26%]"></div>
              <div class="w-px h-6 bg-border absolute right-[26%]"></div>
            </div>

            <!-- Children from different spouses -->
            <div class="flex items-center justify-between w-full gap-4">
              <div
                class="px-2.5 py-1.5 rounded-lg border border-border bg-muted/30 flex flex-col items-center text-center w-full"
              >
                <span class="text-[8px] text-muted-foreground">Con bà Cả</span>
                <span class="text-xs font-medium">Con Trai Cả</span>
              </div>
              <div
                class="px-2.5 py-1.5 rounded-lg border border-border bg-muted/30 flex flex-col items-center text-center w-full"
              >
                <span class="text-[8px] text-muted-foreground">Con bà Hai</span>
                <span class="text-xs font-medium">Con Trai Thứ</span>
              </div>
            </div>
          </div>

          <div
            class="border-t border-border/60 pt-3 flex items-center justify-between text-[10px] text-muted-foreground uppercase font-mono tracking-wider"
          >
            <span>Sơ đồ đa phối ngẫu</span>
            <span>GiaPhảViệt</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- KEY FEATURES GRID SECTION -->
  <section id="features-grid" class="border-y border-border bg-muted/30 py-20">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="text-center max-w-3xl mx-auto space-y-3 mb-16">
        <h2 class="font-serif text-3xl sm:text-4xl font-bold text-foreground">
          {currentT.features_title}
        </h2>
        <p class="text-muted-foreground text-sm sm:text-base font-light">
          {currentT.features_subtitle}
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        <!-- Feature 1: Multiple Languages -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <Globe class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_lang_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_lang_desc}
            </p>
          </div>
        </div>

        <!-- Feature 2: Polygamy -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <Network class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_polygamy_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_polygamy_desc}
            </p>
          </div>
        </div>

        <!-- Feature 3: Custom Fields -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <Layers class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_fields_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_fields_desc}
            </p>
          </div>
        </div>

        <!-- Feature 4: Easy Expand/Collapse -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <Maximize2 class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_expand_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_expand_desc}
            </p>
          </div>
        </div>

        <!-- Feature 5: Blood Relatives -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <Users class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_blood_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_blood_desc}
            </p>
          </div>
        </div>

        <!-- Feature 6: Quick Add Relative -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <UserPlus class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_quick_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_quick_desc}
            </p>
          </div>
        </div>

        <!-- Feature 7: Kinship Calculator -->
        <div
          class="rounded-2xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-shadow space-y-4 lg:col-span-3"
        >
          <div
            class="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"
          >
            <Search class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-base font-bold mb-2">{currentT.feat_calc_title}</h3>
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed font-light">
              {currentT.feat_calc_desc}
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- INTERACTIVE KINSHIP DEMO SECTION -->
  <section id="kinship-demo" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
    <div class="rounded-3xl border border-border bg-card p-8 md:p-12 shadow-md">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <!-- Selection Form Left -->
        <div class="lg:col-span-5 space-y-5">
          <div
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 text-primary text-xs font-semibold"
          >
            <Sparkles class="h-3.5 w-3.5" />
            <span>Thử Nghiệm Trực Quan</span>
          </div>

          <h3 class="font-serif text-3xl font-bold">
            {currentT.demo_sec_title}
          </h3>

          <p class="text-sm text-muted-foreground font-light leading-relaxed">
            {currentT.demo_sec_desc}
          </p>

          <div class="space-y-4 pt-2">
            <!-- Dropdown A -->
            <div class="space-y-1.5">
              <label
                for="source-select"
                class="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider"
                >{currentT.compare_person}</label
              >
              <div class="relative">
                <select
                  id="source-select"
                  bind:value={kinshipSource}
                  class="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary cursor-pointer appearance-none"
                >
                  {#each demoNodes as node}
                    <option value={node.id}>
                      {node.firstName} ({node.lastName})
                    </option>
                  {/each}
                </select>
                <div
                  class="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-muted-foreground"
                >
                  <ChevronRight class="h-4 w-4 rotate-90" />
                </div>
              </div>
            </div>

            <!-- Dropdown B -->
            <div class="space-y-1.5">
              <label
                for="target-select"
                class="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider"
                >{currentT.compare_to}</label
              >
              <div class="relative">
                <select
                  id="target-select"
                  bind:value={kinshipTarget}
                  class="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-primary cursor-pointer appearance-none"
                >
                  {#each demoNodes.filter((n) => n.id !== kinshipSource) as node}
                    <option value={node.id}>
                      {node.firstName} ({node.lastName})
                    </option>
                  {/each}
                </select>
                <div
                  class="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-muted-foreground"
                >
                  <ChevronRight class="h-4 w-4 rotate-90" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Result Panel Right -->
        <div class="lg:col-span-7 h-full flex flex-col justify-center">
          <div
            class="bg-muted/40 border border-border rounded-2xl p-6 flex flex-col justify-between shadow-inner min-h-[220px]"
          >
            <div>
              <span class="block text-xs font-semibold text-primary uppercase tracking-wider mb-1"
                >{currentT.calculated_term}</span
              >
              <h4 class="text-3xl font-bold text-foreground leading-tight">
                {kinshipDemoResult.termVi}
              </h4>
              <p class="text-xs text-muted-foreground mt-1">
                English translation: {kinshipDemoResult.termEn}
              </p>
            </div>

            <!-- Path visualization -->
            <div class="border-t border-border pt-5 mt-5">
              <span
                class="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2.5"
                >{currentT.traversal_path}</span
              >
              <div class="flex flex-wrap items-center gap-2 text-xs">
                {#each pathDisplayNames as name, i}
                  <span
                    class="px-2.5 py-1.5 rounded-lg border border-border bg-background font-medium shadow-sm"
                  >
                    {name}
                  </span>
                  {#if i < pathDisplayNames.length - 1}
                    <ChevronRight class="h-3.5 w-3.5 text-primary stroke-[2]" />
                  {/if}
                {/each}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- WHY US SECTION -->
  <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center space-y-12">
    <div class="max-w-3xl mx-auto space-y-3">
      <h2 class="font-serif text-3xl font-bold">{currentT.why_us}</h2>
      <p class="text-muted-foreground font-light text-sm sm:text-base max-w-xl mx-auto">
        {currentT.why_us_desc}
      </p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
      <div class="flex flex-col items-center text-center space-y-3 p-4">
        <div
          class="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary"
        >
          <BookOpen class="h-5 w-5" />
        </div>
        <h4 class="text-base font-bold">Văn Hóa Truyền Thống</h4>
        <p class="text-xs sm:text-sm text-muted-foreground font-light max-w-xs leading-relaxed">
          Tôn trọng văn hóa tâm linh Việt Nam, ghi chép ngày giỗ âm lịch, nơi an táng và vai vế gia
          đình.
        </p>
      </div>

      <div class="flex flex-col items-center text-center space-y-3 p-4">
        <div
          class="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary"
        >
          <Eye class="h-5 w-5" />
        </div>
        <h4 class="text-base font-bold">Bảo Mật Hàng Đầu</h4>
        <p class="text-xs sm:text-sm text-muted-foreground font-light max-w-xs leading-relaxed">
          Gia phả là riêng tư. Bạn hoàn toàn làm chủ việc phân quyền ai được chỉnh sửa hay được xem
          thông tin dòng họ.
        </p>
      </div>

      <div class="flex flex-col items-center text-center space-y-3 p-4">
        <div
          class="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary"
        >
          <HeartHandshake class="h-5 w-5" />
        </div>
        <h4 class="text-base font-bold">Kết Nối Thế Hệ</h4>
        <p class="text-xs sm:text-sm text-muted-foreground font-light max-w-xs leading-relaxed">
          Giao diện tối giản giúp các cụ lớn tuổi hay con cháu trẻ thế hệ sau đều dễ dàng tiếp cận
          và lưu truyền.
        </p>
      </div>
    </div>
  </section>

  <!-- CTA BLOCK -->
  <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
    <div
      class="max-w-4xl mx-auto rounded-3xl border border-border bg-card p-10 sm:p-16 text-center space-y-6 shadow-lg"
    >
      <h2 class="font-serif text-3xl sm:text-4xl font-bold leading-tight">
        Gìn giữ cây gia phả của gia đình bạn ngay hôm nay
      </h2>
      <p
        class="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto font-light leading-relaxed"
      >
        Bắt đầu ghi lại biên niên sử của dòng họ. Mời người thân cùng chỉnh sửa, tra cứu thông tin
        và lưu truyền di sản lâu bền.
      </p>

      <div class="pt-4 flex justify-center">
        {#if data.signedIn}
          <a href="/trees">
            <Button size="lg" class="rounded-xl px-8 py-5 font-semibold">
              {currentT.dashboard_btn}
            </Button>
          </a>
        {:else}
          <a href="/register">
            <Button size="lg" class="rounded-xl px-8 py-5 font-semibold">
              {currentT.start_btn}
            </Button>
          </a>
        {/if}
      </div>
    </div>
  </section>

  <!-- FOOTER -->
  <footer class="border-t border-border bg-muted/40 py-10 text-muted-foreground text-xs">
    <div
      class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6"
    >
      <div class="flex items-center gap-2 font-serif text-base font-bold text-foreground">
        <FolderTree class="h-5 w-5 text-primary" />
        <span>GiaPhảViệt</span>
      </div>
      <div>
        <p>&copy; 2026 GiaPhảViệt. All rights reserved. Rõ ràng, tối giản, tinh tế.</p>
      </div>
      <div class="flex items-center gap-4 text-xs font-medium">
        <a href="#kinship-demo" class="hover:text-foreground transition-colors">Demo</a>
        <a href="/login" class="hover:text-foreground transition-colors">{currentT.login}</a>
        <a href="/register" class="hover:text-foreground transition-colors">{currentT.register}</a>
      </div>
    </div>
  </footer>
</div>
