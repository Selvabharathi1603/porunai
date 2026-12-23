"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import styles from "./Cafe.module.css";
import {
  CafeCategory,
  CafeItem,
  CafeMenuBookCms,
  CafeMotionPreset,
  formatPaiseInr,
} from "@/types/cafeCms";

interface MenuPageEntry {
  pageIndex: number;
  category: CafeCategory;
  isContinued: boolean;
  items: CafeItem[];
}

interface CafeMenuBookSectionProps {
  data: CafeMenuBookCms;
  categories: CafeCategory[];
  items: CafeItem[];
  motionPreset: CafeMotionPreset;
  viewMode: "book" | "list";
  onViewModeChange: (mode: "book" | "list") => void;
  selectedItemId: string;
  onSelectItemId: (id: string) => void;
  onBackToFavourite?: () => void;
  backToFavouriteLabel?: string;
}

/**
 * Estimates row weight so longer descriptions split cleanly without clipping or nested scrollbars.
 */
function itemBudgetWeight(item: CafeItem): number {
  const descLen = (item.description_en || "").length;
  const variantCount = (item.variants || []).length;
  let weight = 1;
  if (descLen > 85) weight += 0.5;
  if (variantCount > 2) weight += 0.4;
  return weight;
}

export default function CafeMenuBookSection({
  data,
  categories,
  items,
  motionPreset,
  viewMode,
  onViewModeChange,
  selectedItemId,
  onSelectItemId,
  onBackToFavourite,
  backToFavouriteLabel = "Back to Favourites",
}: CafeMenuBookSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [isMobile,setMobile]=useState(false);
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<Record<string, string>>({});
  const [activePageIndex, setActivePageIndex] = useState(0);
  const isMotionOn = motionPreset !== "off" && data.pageTurnEnabled !== false;
  // Group visible items by category
  const itemsByCategory = useMemo(() => {
    const map = new Map<string, CafeItem[]>();
    for (const c of categories) map.set(c.id, []);
    for (const it of items) {
      const list = map.get(it.category_id);
      if (list) list.push(it);
    }
    return map;
  }, [categories, items]);

  const activeCategories = useMemo(
    () => categories.filter((c) => (itemsByCategory.get(c.id)?.length || 0) > 0),
    [categories, itemsByCategory]
  );

  // Build dynamic pages keeping category heading with its first item
  const pages = useMemo<MenuPageEntry[]>(() => {
    const budgetPerPage = isMobile ? 3.6 : 4.0;
    const result: MenuPageEntry[] = [];
    for (const cat of activeCategories) {
      const catItems = itemsByCategory.get(cat.id) || [];
      let currentChunk: CafeItem[] = [];
      let currentWeight = 0.7; // category heading weight
      let isContinued = false;

      for (const it of catItems) {
        const w = itemBudgetWeight(it);
        if (currentChunk.length > 0 && currentWeight + w > budgetPerPage) {
          result.push({
            pageIndex: result.length,
            category: cat,
            isContinued,
            items: currentChunk,
          });
          isContinued = true;
          currentChunk = [it];
          currentWeight = 0.6 + w;
        } else {
          currentChunk.push(it);
          currentWeight += w;
        }
      }

      if (currentChunk.length > 0) {
        result.push({
          pageIndex: result.length,
          category: cat,
          isContinued,
          items: currentChunk,
        });
      }
    }
    return result;
  }, [activeCategories, itemsByCategory, isMobile]);


  useEffect(()=>{

    const update=()=>setMobile((sectionRef.current?.clientWidth||innerWidth)<768);
    const frame=requestAnimationFrame(update);
    const observer=new ResizeObserver(update);
    if(sectionRef.current)observer.observe(sectionRef.current);
    return ()=>{cancelAnimationFrame(frame);observer.disconnect()};
  },[]);

  const coverEnabled = data.coverEnabled !== false;
  const turnStep = Math.min(550,Math.max(200,Number(data.scrollDistance)||340));
  const jump = useRef<(index:number, smooth?:boolean)=>void>(()=>{});
  useEffect(()=>{
    const container=trackRef.current;
    const toolbar=bar.current;
    if(!container||!toolbar||viewMode!=="book")return;
    const sheets=Array.from(container.querySelectorAll<HTMLElement>("[data-sheet]"));
    if(!sheets.length)return;
    const reduce=matchMedia("(prefers-reduced-motion: reduce)");
    const cover=container.querySelector<HTMLButtonElement>("[data-cover]");
    const deck=container.querySelector<HTMLElement>("[data-deck]")!;
    let scroller:HTMLElement|null=container.parentElement;
    while(scroller&&!/^(auto|scroll)$/.test(getComputedStyle(scroller).overflowY))scroller=scroller.parentElement;
    const viewport=scroller||window;
    const offset=()=>scroller?.getBoundingClientRect().top??0;
    const stops:number[]=[];
    const overflow:number[]=[];
    let frame=0, top=0, previous=-1;
    const leaf=container.querySelector<HTMLElement>("[data-leaf]")!;
    let animation:Animation|undefined;
    function update(){
      frame=0;
      const distance=top+offset()-container!.getBoundingClientRect().top;
      if(cover){
        const fraction=Math.max(0,Math.min(1,distance/stops[0]));
        const progress=distance>=stops[0]-1?1:reduce.matches||!isMotionOn?0:fraction*fraction*(3-2*fraction);
        cover.parentElement!.style.setProperty("--open",String(progress));
        cover.hidden=progress>=.999;
        deck.inert=progress<.999;
      }
      let index=0;
      while(index+1<stops.length&&distance>=stops[index+1]-1)index++;
      const page=sheets[index];
      const shift=Math.min(overflow[index],Math.max(0,distance-stops[index]));
      page.style.marginTop=-shift+"px";
      if(index===previous)return;
      animation?.cancel();
      if(previous>=0){
        const old=sheets[previous];
        old.removeAttribute("data-open");
        old.style.marginTop="";
        old.inert=true;
      }
      page.inert=false;
      page.dataset.open="true";
      if(previous>=0&&isMotionOn&&!reduce.matches&&Math.abs(index-previous)===1){
        const forward=index>previous;
        const single=container!.clientWidth<768;
        leaf.style.transformOrigin=forward?"left center":"right center";
        leaf.style.left=forward&&!single?"50%":"0";
        leaf.style.width=single?"100%":"50%";
        const sign=forward?-1:1;
        animation=leaf.animate([
          {transform:"perspective(1400px) rotateY(0deg)",opacity:.96},
          {transform:"perspective(1400px) rotateY("+sign*87+"deg)",opacity:.84,offset:.5},
          {transform:"perspective(1400px) rotateY("+sign*173+"deg)",opacity:0}
        ],{duration:motionPreset==="subtle"?245:460,easing:"cubic-bezier(.25,.12,.25,1)"});
      }
      previous=index;
      setActivePageIndex(index);
    }
    function measure(){
      top=parseFloat(getComputedStyle(container!).getPropertyValue("--nav"));
      const header=toolbar!.offsetHeight+14;
      const available=Math.max(140,(scroller?.clientHeight||window.innerHeight)-top-header-16);
      const step=turnStep;
      let distance=cover?step:0;
      sheets.forEach((sheet,i)=>{
        stops[i]=distance;
        const last=i===sheets.length-1;
        overflow[i]=last?0:Math.max(0,sheet.offsetHeight-available);
        distance+=last?sheet.offsetHeight:overflow[i]+step;
      });
      container!.style.height=header+distance+"px";
      update();
    }
    function queue(){if(!frame)frame=requestAnimationFrame(update)}
    container.dataset.ready="true";
    sheets.forEach(sheet=>{sheet.inert=true});
    measure();
    jump.current=(index,smooth)=>{
      if(stops[index]===undefined)return;
      const y=(scroller?.scrollTop??window.scrollY)+container.getBoundingClientRect().top-offset()-top+stops[index];
      viewport.scrollTo({top:y,behavior:smooth&&isMotionOn&&!reduce.matches?"smooth":"instant"});
      update();
    };
    function jumpToItem(e:Event){
      const index=sheets.findIndex(sheet=>sheet.contains(e.target as Node));
      if(index<0)return;
      jump.current(index);
      const item=(e.target as HTMLElement).getBoundingClientRect();
      const extra=Math.min(overflow[index],Math.max(0,item.top-toolbar!.getBoundingClientRect().bottom-24));
      if(extra){viewport.scrollBy({top:extra,behavior:"instant"});update()}
      e.preventDefault();
    }
    const resize=new ResizeObserver(measure);
    sheets.forEach(sheet=>resize.observe(sheet));
    resize.observe(toolbar);
    container.addEventListener("cafe-reveal",jumpToItem);
    window.addEventListener("resize",measure);
    viewport.addEventListener("scroll",queue,{passive:true});
    return ()=>{
      cancelAnimationFrame(frame);animation?.cancel();resize.disconnect();
      container.removeEventListener("cafe-reveal",jumpToItem);
      window.removeEventListener("resize",measure);
      viewport.removeEventListener("scroll",queue);
      delete container.dataset.ready;
      deck.inert=false;
      container.style.height="";
      sheets.forEach(sheet=>{sheet.inert=false;delete sheet.dataset.open;sheet.style.marginTop=""});
    };
  },[pages,viewMode,isMotionOn,motionPreset,coverEnabled,turnStep]);

  const effectivePageIndex = Math.min(activePageIndex, Math.max(0, pages.length - 1));
  const currentPage = pages[effectivePageIndex] || null;
  useEffect(()=>{
    const active=bar.current?.querySelector<HTMLElement>("[aria-current]");
    if(active?.parentElement){
      const row=active.parentElement;
      row.scrollTo({left:active.offsetLeft-(row.clientWidth-active.offsetWidth)/2,
        behavior:isMotionOn&&!matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});
    }
  },[currentPage?.category.id,viewMode,isMotionOn]);

  function scrollToPageStop(index:number){jump.current(index,true)}
  const renderItemPrice = (item: CafeItem) => {
    const variants = item.variants || [];
    if (variants.length === 0) {
      return formatPaiseInr(null, false, data.unpricedLabel, data.freeLabel);
    }
    const chosenId = selectedVariantByItem[item.id] || variants[0]?.id;
    const v = variants.find((x) => x.id === chosenId) || variants[0];
    return formatPaiseInr(v?.price_paise, v?.is_free, data.unpricedLabel, data.freeLabel);
  };

  return (
    <section
      id="menu-book"
      ref={sectionRef}
      tabIndex={-1}
      className={`${styles.table} bg-[#0B1B14] text-white pt-10 pb-5 sm:pt-12 sm:pb-6 px-4 sm:px-6 lg:px-8 border-t border-white/10 focus:outline-none`}
    >
      <div aria-hidden="true" className={styles.wood} style={{
        "--tabletop":"url("+JSON.stringify(data.woodTableImageUrl||"/uploads/cafe/menu/table-5d3dcca9.png")+")"
      } as React.CSSProperties} />
      <div className="mx-auto max-w-[1200px] space-y-6">
        {/* Section Header + View Controls */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <h2
              id="menu-book-heading"
              tabIndex={-1}
              className="font-editorial text-3xl sm:text-4xl font-semibold text-white focus:outline-none"
            >
              {data.heading}
            </h2>
            {data.subheading && (
              <p className="text-base leading-relaxed text-white/80">{data.subheading}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBackToFavourite && (
              <button
                type="button"
                onClick={onBackToFavourite}
                className="rounded-full border border-[#F5C724]/55 bg-[#122B21] px-4 py-2 min-h-[44px] text-xs font-semibold text-[#F5C724] hover:bg-[#17362A] cursor-pointer"
              >
                {backToFavouriteLabel}
              </button>
            )}

            <div className="inline-flex rounded-full border border-white/15 bg-[#122B21] p-1">
              <button
                type="button"
                onClick={() => onViewModeChange("book")}
                aria-pressed={viewMode === "book"}
                className={`rounded-full px-4 py-2 min-h-[40px] text-xs font-semibold transition cursor-pointer ${
                  viewMode === "book" ? "bg-[#F5C724] text-[#122B21]" : "text-white/85 hover:text-white"
                }`}
              >
                {data.bookViewLabel || "Book View"}
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange("list")}
                aria-pressed={viewMode === "list"}
                className={`rounded-full px-4 py-2 min-h-[40px] text-xs font-semibold transition cursor-pointer ${
                  viewMode === "list" ? "bg-[#F5C724] text-[#122B21]" : "text-white/85 hover:text-white"
                }`}
              >
                {data.listViewLabel || "List View"}
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {activeCategories.length === 0 || items.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-[#122B21]/85 p-8 sm:p-12 text-center">
            <p className="text-base text-white/85">
              {data.emptyState || "Menu items are being updated. Please check back shortly."}
            </p>
          </div>
        ) : viewMode === "list" ? (
          /* ======================== FULL ACCESSIBLE LIST VIEW ======================== */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {activeCategories.map((cat) => {
              const catItems = itemsByCategory.get(cat.id) || [];
              return (
                <div
                  key={cat.id}
                  className="rounded-2xl border border-[#122B21]/15 bg-[#F8F3E6] text-[#122B21] p-6 space-y-4 shadow-lg"
                >
                  <div className="border-b border-[#122B21]/15 pb-3">
                    <h3 className="font-editorial text-2xl font-semibold text-[#122B21]">
                      {cat.name_en}
                    </h3>
                    {cat.subtitle_en && (
                      <p className="text-sm text-[#122B21]/75">{cat.subtitle_en}</p>
                    )}
                  </div>

                  <ul className="divide-y divide-[#122B21]/10">
                    {catItems.map((item) => (
                      <li key={item.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 items-baseline">
                          <span className="min-w-0 text-base font-semibold text-[#122B21] break-words">
                            {item.title_en}
                          </span>
                          <span className="tabular-nums whitespace-nowrap text-base font-bold text-[#122B21]">
                            {renderItemPrice(item)}
                          </span>
                        </div>
                        {item.description_en && (
                          <p className="text-sm leading-relaxed text-[#122B21]/80">
                            {item.description_en}
                          </p>
                        )}
                        {(item.variants || []).length > 1 && (
                          <div className="flex flex-wrap gap-2 pt-1 text-xs text-[#122B21]/75">
                            {item.variants.map((v) => (
                              <span key={v.id} className="rounded-md bg-[#122B21]/8 px-2 py-0.5 tabular-nums">
                                {v.label_en}: {formatPaiseInr(v.price_paise, v.is_free, data.unpricedLabel, data.freeLabel)}
                              </span>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <div ref={trackRef} className={styles.book} data-motion={isMotionOn}>
            <div className={styles.stage}>
            <div className={styles.bar} ref={bar}>
              <div role="group" aria-label="Menu categories">
                {activeCategories.map(cat=><button key={cat.id} type="button"
                  aria-current={cat.id===currentPage?.category.id?"true":undefined}
                  onClick={()=>scrollToPageStop(pages.findIndex(pg=>pg.category.id===cat.id))}>{cat.name_en}</button>)}
              </div>
              {pages.length>1&&<select aria-label="Menu page" value={effectivePageIndex}
                onChange={e=>scrollToPageStop(Number(e.target.value))}>
                {pages.map(pg=><option key={pg.pageIndex} value={pg.pageIndex}>Page {pg.pageIndex+1} / {pages.length}</option>)}
              </select>}
            </div>

              {/* Desktop / Tablet Centered Spread (natural single-page flow on phones) */}
              <div className={styles.binding} data-mobile={isMobile} style={{
                "--open":coverEnabled?0:1,
                "--paper":"url("+JSON.stringify(data.pageTextureUrl||"/uploads/cafe/menu/page-b43d0878.png")+")",
                "--spread":"url("+JSON.stringify(data.openBookImageUrl||"/uploads/cafe/menu/open-book-3dc09288.png")+")",
              } as React.CSSProperties}>
                {coverEnabled&&<button type="button" className={styles.cover} data-cover=""
                  onClick={()=>jump.current(0,true)} aria-label={data.openLabel||"Open menu"}
                  style={{backgroundImage:"url("+JSON.stringify(data.coverImageUrl||"/uploads/cafe/menu/cover-f7c94221.png")+")"}}>
                  <span>{data.coverBrand||"Porunai Café"}</span>
                  <strong>{data.coverTitle||"Menu"}</strong>
                  <span>{data.openLabel||"Scroll or tap to open"}</span>
                </button>}
              <div className={styles.deck} data-deck="">
                <div className={styles.leaves} aria-hidden="true"><div className={styles.leaf} data-leaf=""/></div>
              {isMobile ? (
                <>
                  {pages.map((pg) => (
                    <div
                      key={pg.pageIndex} data-sheet={pg.pageIndex}
                      className="rounded-2xl border border-[#122B21]/15 bg-[#F8F3E6] text-[#122B21] p-5 space-y-4 shadow-xl"
                    >
                      <div className="border-b border-[#122B21]/15 pb-2.5 flex items-baseline justify-between gap-2">
                        <h3 className="font-editorial text-2xl font-semibold text-[#122B21]">
                          {pg.category.name_en}
                        </h3>
                        <span className="text-xs text-[#122B21]/65 tabular-nums">
                          Page {pg.pageIndex + 1} of {pages.length}
                        </span>
                      </div>

                      <div className="space-y-3.5">
                        {pg.items.map((item) => (
                          <div
                            key={item.id} id={"cafe-item-"+item.id} tabIndex={-1}
                            className="rounded-xl border border-[#122B21]/12 bg-white/60 p-3.5 space-y-2"
                          >
                            <div className="flex items-start gap-3">
                              {item.image_url && (
                                <img
                                  src={item.image_url}
                                  alt={item.alt_text_en || item.title_en}
                                  className="h-16 w-16 shrink-0 rounded-lg object-contain bg-[#122B21]/5 p-1"
                                />
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap justify-between gap-x-3 items-baseline">
                                  <span className="min-w-0 text-base font-semibold text-[#122B21] break-words">
                                    {item.title_en}
                                  </span>
                                  <span className="tabular-nums whitespace-nowrap text-base font-bold text-[#122B21]">
                                    {renderItemPrice(item)}
                                  </span>
                                </div>
                                {item.description_en && (
                                  <p className="text-sm leading-relaxed text-[#122B21]/80">
                                    {item.description_en}
                                  </p>
                                )}
                              </div>
                            </div>
                            {item.variants?.length>1&&<div className={styles.variants}>{item.variants.map(v=>
                              <button key={v.id} type="button" aria-pressed={(selectedVariantByItem[item.id]||item.variants[0].id)===v.id}
                                onClick={()=>setSelectedVariantByItem(prev=>({...prev,[item.id]:v.id}))}>{v.label_en} · {formatPaiseInr(v.price_paise,v.is_free,data.unpricedLabel,data.freeLabel)}</button>)}</div>}
                            {!item.is_available&&<p>Currently unavailable</p>}
                            {!!item.dietary_tags?.length&&<p>Dietary: {item.dietary_tags.join(", ")}</p>}
                            {!!item.allergens?.length&&<p>Allergens: {item.allergens.join(", ")}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              ) : pages.map(currentPage=>{
                const selectedItem=currentPage.items.find(item=>item.id===selectedItemId)??currentPage.items[0];
                return (
                <div key={currentPage.pageIndex} data-sheet={currentPage.pageIndex} className="mx-auto w-full max-w-[900px]">
                  <div
                    className="relative rounded-2xl border border-[#F5C724]/30 bg-[#122B21] p-2.5 sm:p-3 shadow-2xl"
                    style={{ perspective: "1400px" }}
                  >
                    <div className="relative grid grid-cols-12 rounded-xl bg-[#F8F3E6] text-[#122B21] overflow-hidden ">
                      {/* Narrow center seam */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-[#122B21]/15 z-10"
                      />

                      {/* Left Page: Category + Item Rows */}
                      <div className="col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-4 border-r border-[#122B21]/10">
                        <div className="space-y-4">
                          {currentPage && (
                            <div className="border-b border-[#122B21]/15 pb-3">
                              <h3 className="font-editorial text-2xl font-semibold text-[#122B21]">
                                {currentPage.category.name_en}
                                {currentPage.isContinued ? " (Continued)" : ""}
                              </h3>
                              {currentPage.category.subtitle_en && (
                                <p className="text-sm text-[#122B21]/75">
                                  {currentPage.category.subtitle_en}
                                </p>
                              )}
                            </div>
                          )}

                          <ul className="space-y-2.5">
                            {(currentPage?.items || []).map((item) => {
                              const isSelected = selectedItem?.id === item.id;
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    id={"cafe-item-"+item.id}
                                    onClick={() => onSelectItemId(item.id)}
                                    aria-pressed={isSelected}
                                    className={`w-full text-left rounded-xl px-3.5 py-2.5 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#122B21] ${
                                      isSelected
                                        ? "bg-[#122B21] text-white"
                                        : "hover:bg-[#122B21]/8 text-[#122B21]"
                                    }`}
                                  >
                                    <div className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-3 items-baseline">
                                      <span className="min-w-0 text-base font-semibold break-words">
                                        {item.title_en}
                                      </span>
                                      <span
                                        className={`tabular-nums whitespace-nowrap text-base font-bold ${
                                          isSelected ? "text-[#F5C724]" : "text-[#122B21]"
                                        }`}
                                      >
                                        {renderItemPrice(item)}
                                      </span>
                                    </div>
                                    {item.description_en && (
                                      <p
                                        className={`mt-1 text-sm leading-snug ${
                                          isSelected ? "text-white/80" : "text-[#122B21]/75"
                                        }`}
                                      >
                                        {item.description_en}
                                      </p>
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>

                        {data.footerNote && (
                          <p className="text-xs text-[#122B21]/65 border-t border-[#122B21]/10 pt-3">
                            {data.footerNote}
                          </p>
                        )}
                      </div>

                      {/* Right Page: Selected Item Photo + Details */}
                      <div className="col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-4 bg-[#FAF6EC]">
                        {selectedItem ? (
                          <>
                            <div className="space-y-4">
                              {selectedItem.image_url && (
                                <div className="flex items-center justify-center rounded-xl bg-[#122B21]/5 p-4 h-48">
                                  <img
                                    src={selectedItem.image_url}
                                    alt={selectedItem.alt_text_en || selectedItem.title_en}
                                    className="max-h-full max-w-full object-contain drop-shadow-[0_12px_20px_rgba(18,43,33,0.22)]"
                                  />
                                </div>
                              )}

                              <div className="space-y-2">
                                <div className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-3 items-baseline">
                                  <h4 className="min-w-0 font-editorial text-2xl font-semibold text-[#122B21] break-words">
                                    {selectedItem.title_en}
                                  </h4>
                                  <span className="tabular-nums whitespace-nowrap text-lg font-bold text-[#122B21]">
                                    {renderItemPrice(selectedItem)}
                                  </span>
                                </div>

                                {selectedItem.description_en && (
                                  <p className="text-base leading-relaxed text-[#122B21]/85">
                                    {selectedItem.description_en}
                                  </p>
                                )}
                              </div>

                              {/* Variant choices */}
                              {(selectedItem.variants || []).length > 1 && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {selectedItem.variants.map((v) => {
                                    const activeVar =
                                      (selectedVariantByItem[selectedItem.id] ||
                                        selectedItem.variants[0]?.id) === v.id;
                                    return (
                                      <button
                                        key={v.id}
                                        type="button"
                                        onClick={() =>
                                          setSelectedVariantByItem((prev) => ({
                                            ...prev,
                                            [selectedItem.id]: v.id,
                                          }))
                                        }
                                        className={`rounded-full px-3.5 py-1.5 min-h-[38px] text-xs font-semibold tabular-nums transition cursor-pointer ${
                                          activeVar
                                            ? "bg-[#122B21] text-[#F5C724]"
                                            : "border border-[#122B21]/25 text-[#122B21] hover:border-[#122B21]"
                                        }`}
                                      >
                                        {v.label_en} ·{" "}
                                        {formatPaiseInr(
                                          v.price_paise,
                                          v.is_free,
                                          data.unpricedLabel,
                                          data.freeLabel
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Plain-text dietary & allergen info */}
                            <div className="space-y-1.5 border-t border-[#122B21]/10 pt-3 text-xs text-[#122B21]/75">
                              {!selectedItem.is_available && (
                                <div className="font-semibold text-amber-800">
                                  Currently unavailable at counter
                                </div>
                              )}
                              {(selectedItem.dietary_tags || []).length > 0 && (
                                <div>Dietary: {selectedItem.dietary_tags.join(", ")}</div>
                              )}
                              {(selectedItem.allergens || []).length > 0 && (
                                <div>Allergens: {selectedItem.allergens.join(", ")}</div>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center justify-center h-full text-sm text-[#122B21]/70">
                            Select an item to view details.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                );
              })}
              </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
