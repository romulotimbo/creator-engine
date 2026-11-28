SET search_path TO creator_engine;
COPY (
  SELECT id, nome,
    "cpcMinimo", "cpcMaximo", "cpcMedioEsperado", "volumeBuscaMensal",
    "keywordsPrioritarias", "scoreCalculado", "completudeDados", "brandBiddingPermitido"
  FROM "OfertaDecisao"
  WHERE id IN ('cmt1xqg1w003gnv019xh0w6bw','cms9ccbge00m7n2012vp4oo6c','cms9cc8av00aen2018wxt5cbg','cmsovgrch002ck901n6ulc26s','cmufhnfe200ganz01z8k10xuk','cms9cc80u0099n201dx683nrh','cms9cc6gs003xn201mk45ba6n','cmufhnf9l00g8nz01f30pjh1r','cmufhnbcw00ebnz01dsadbu6m','cms9cc6ss004mn201p4srcpwj','cms9cc6v4004wn201xtt6tvq2','cmufhnbm500einz01t7ds0iou','cmufhnbj900eenz01iz31qjcx','cmsovh09e003qk901vl3iwn7p','cms9cc9qv00gan201bgiy3a05','cms9ccg9w00sxn20114jwcb0g','cmu1o5xss000cnz01tjpmlk2c','cms9cc7790063n2013j8bc5t8','cms9cc8vz00d1n201rn57hfjb','cms9cc6up004vn20192vo948y','cms8b0cto0003n201unm8rrgl','cms9cc6b8003pn201qwziyecg','cms9cc6s7004jn2016k9pwg8w','cms9cc6tv004sn201527hjdha','cms9cc6wg004zn201ya6tgijl','cmsovgpjz001yk901agjzir6p','cms9cc7zh0094n201aimxmhle','cmsovgp8i001sk901yv5ihjpc','cmufhnbll00ehnz01oc93cmfu','cms9cc6t9004on201kdttpryk','cms9cc9op00ftn20149ug9npu','cms9cc6rf004dn201o19veuat','cms9cc79n006cn201gc03zw7s','cms9cc8vl00cwn2012f2mnd6l','cmufhnbrb00ennz016ue0i6yi','cms9cc7o70083n2013qiiuskm','cmsovgovn001pk9015uggrs5i','cms9cchx200ykn201lk04n9j4','cms9cc6x70051n2013aj5rxo2','cms9ccgao00szn201a5edr3az','cms9cc6yg0057n2016dnwv7o9','cmufhnb9o00e9nz011396ystc','cms9cc75p005un201ks9qhc3p','cms9cc8y600dnn201f86yq694','cms9ccarz00khn201rh7zn5w9')
  ORDER BY nome
) TO STDOUT WITH (FORMAT csv, HEADER true);
